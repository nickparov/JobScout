import { describe, expect, it } from 'vitest';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import { JobNotFoundError } from '../../../../src/modules/jobs/domain/errors/JobNotFoundError.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';
import { BatchJobActions } from '../../../../src/modules/jobs/application/use-cases/BatchJobActions.js';
import { DeleteJob } from '../../../../src/modules/jobs/application/use-cases/DeleteJob.js';
import { MarkJobApplied } from '../../../../src/modules/jobs/application/use-cases/MarkJobApplied.js';
import { UnmarkJobPending } from '../../../../src/modules/jobs/application/use-cases/UnmarkJobPending.js';

describe('job board use cases', () => {
  async function seed() {
    const repo = new InMemoryJobRepository();
    const { job } = await repo.upsertDiscoveredJob({
      source: JobSource.LEVER,
      externalId: 'job-1',
      title: 'Engineer',
      company: 'Acme',
      applicationUrl: 'https://example.com/apply',
    });
    return { repo, job };
  }

  async function seedMany(count: number) {
    const repo = new InMemoryJobRepository();
    const jobs = [];
    for (let i = 0; i < count; i += 1) {
      const { job } = await repo.upsertDiscoveredJob({
        source: JobSource.LEVER,
        externalId: `job-${i}`,
        title: `Engineer ${i}`,
        company: 'Acme',
        applicationUrl: `https://example.com/apply/${i}`,
      });
      jobs.push(job);
    }
    return { repo, jobs };
  }

  it('marks applied and unmarks pending', async () => {
    const { repo, job } = await seed();
    const mark = new MarkJobApplied(repo);
    const unmark = new UnmarkJobPending(repo);

    const submitted = await mark.execute(job.id);
    expect(submitted.status).toBe(JobStatus.SUBMITTED);

    const pending = await unmark.execute(job.id);
    expect(pending.status).toBe(JobStatus.PENDING);
  });

  it('deletes a job', async () => {
    const { repo, job } = await seed();
    const del = new DeleteJob(repo);
    await del.execute(job.id);
    expect(await repo.findById(job.id)).toBeNull();
  });

  it('throws JobNotFoundError for missing ids', async () => {
    const repo = new InMemoryJobRepository();
    await expect(new DeleteJob(repo).execute('missing')).rejects.toBeInstanceOf(
      JobNotFoundError
    );
    await expect(
      new MarkJobApplied(repo).execute('missing')
    ).rejects.toBeInstanceOf(JobNotFoundError);
    await expect(
      new UnmarkJobPending(repo).execute('missing')
    ).rejects.toBeInstanceOf(JobNotFoundError);
  });

  it('batch marks applied and unmarks pending', async () => {
    const { repo, jobs } = await seedMany(3);
    const batch = new BatchJobActions(repo);
    const ids = jobs.map((j) => j.id);

    const applied = await batch.execute({ ids, action: 'apply' });
    expect(applied.action).toBe('apply');
    if (applied.action !== 'apply') throw new Error('expected apply');
    expect(applied.items).toHaveLength(3);
    expect(applied.items.every((j) => j.status === JobStatus.SUBMITTED)).toBe(
      true
    );

    const unmarked = await batch.execute({ ids, action: 'unmark' });
    expect(unmarked.action).toBe('unmark');
    if (unmarked.action !== 'unmark') throw new Error('expected unmark');
    expect(unmarked.items.every((j) => j.status === JobStatus.PENDING)).toBe(
      true
    );
  });

  it('batch removes jobs and deduplicates ids', async () => {
    const { repo, jobs } = await seedMany(2);
    const batch = new BatchJobActions(repo);
    const a = jobs[0]!;
    const b = jobs[1]!;

    const result = await batch.execute({
      ids: [a.id, a.id, b.id],
      action: 'remove',
    });
    expect(result).toEqual({ action: 'remove', deleted: 2 });
    expect(await repo.findById(a.id)).toBeNull();
    expect(await repo.findById(b.id)).toBeNull();
  });

  it('batch throws JobNotFoundError when any id is missing', async () => {
    const { repo, jobs } = await seedMany(1);
    const batch = new BatchJobActions(repo);
    const job = jobs[0]!;

    await expect(
      batch.execute({ ids: [job.id, 'missing'], action: 'apply' })
    ).rejects.toBeInstanceOf(JobNotFoundError);
  });
});
