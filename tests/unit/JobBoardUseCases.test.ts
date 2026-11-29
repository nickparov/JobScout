import { describe, expect, it } from 'vitest';
import { JobSource } from '../../src/domain/enums/JobSource.js';
import { JobStatus } from '../../src/domain/enums/JobStatus.js';
import { JobNotFoundError } from '../../src/domain/errors/JobNotFoundError.js';
import { InMemoryJobRepository } from '../../src/infrastructure/persistence/InMemoryJobRepository.js';
import { DeleteJob } from '../../src/application/use-cases/DeleteJob.js';
import { MarkJobApplied } from '../../src/application/use-cases/MarkJobApplied.js';
import { UnmarkJobPending } from '../../src/application/use-cases/UnmarkJobPending.js';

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
});
