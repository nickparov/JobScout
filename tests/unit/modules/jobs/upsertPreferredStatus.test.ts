import { describe, expect, it } from 'vitest';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';

describe('upsert preferredStatus', () => {
  it('inserts SKIPPED when preferredStatus is set', async () => {
    const repo = new InMemoryJobRepository();
    const { job, inserted } = await repo.upsertDiscoveredJob(
      {
        source: JobSource.WEB,
        title: 'Junior QA',
        company: 'NoFit Co',
        applicationUrl: 'https://example.com/jobs/qa',
      },
      { preferredStatus: JobStatus.SKIPPED }
    );
    expect(inserted).toBe(true);
    expect(job.status).toBe(JobStatus.SKIPPED);
  });

  it('preserves existing status on rediscovery', async () => {
    const repo = new InMemoryJobRepository();
    await repo.upsertDiscoveredJob(
      {
        source: JobSource.WEB,
        title: 'Frontend Engineer',
        company: 'Acme',
        applicationUrl: 'https://example.com/jobs/fe',
      },
      { preferredStatus: JobStatus.PENDING }
    );
    await repo.updateStatus(
      (await repo.findByApplicationUrl('https://example.com/jobs/fe'))!.id,
      JobStatus.SUBMITTED
    );
    const { job, inserted } = await repo.upsertDiscoveredJob(
      {
        source: JobSource.WEB,
        title: 'Frontend Engineer',
        company: 'Acme',
        applicationUrl: 'https://example.com/jobs/fe',
      },
      { preferredStatus: JobStatus.SKIPPED }
    );
    expect(inserted).toBe(false);
    expect(job.status).toBe(JobStatus.SUBMITTED);
  });
});
