import { describe, expect, it } from 'vitest';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';
import {
  LIST_JOBS_PAGE_SIZE,
  ListJobs,
} from '../../../../src/modules/jobs/application/use-cases/ListJobs.js';

describe('ListJobs', () => {
  it('returns PENDING and SUBMITTED only, paginated by 50', async () => {
    const repo = new InMemoryJobRepository();
    for (let i = 0; i < 55; i += 1) {
      await repo.upsertDiscoveredJob({
        source: JobSource.GREENHOUSE,
        externalId: `pending-${i}`,
        title: `Role ${i}`,
        company: `Co ${i}`,
        applicationUrl: `https://example.com/a/${i}`,
      });
    }
    const discovered = await repo.upsertDiscoveredJob({
      source: JobSource.GREENHOUSE,
      externalId: 'discovered-1',
      title: 'No URL',
      company: 'Skip',
    });
    expect(discovered.job.status).toBe(JobStatus.DISCOVERED);

    const firstPending = (await repo.listAll()).find(
      (j) => j.status === JobStatus.PENDING
    );
    if (!firstPending) throw new Error('expected pending job');
    await repo.updateStatus(firstPending.id, JobStatus.SUBMITTED);

    const useCase = new ListJobs(repo);
    const page1 = await useCase.execute({ page: 1, sortBy: 'status', sortDir: 'asc' });
    expect(page1.pageSize).toBe(LIST_JOBS_PAGE_SIZE);
    expect(page1.total).toBe(55);
    expect(page1.totalPages).toBe(2);
    expect(page1.items).toHaveLength(50);
    expect(page1.items.every((j) => j.status !== JobStatus.DISCOVERED)).toBe(true);

    const page2 = await useCase.execute({ page: 2 });
    expect(page2.items).toHaveLength(5);
  });

  it('filters by q across company, title, location, and url', async () => {
    const repo = new InMemoryJobRepository();
    await repo.upsertDiscoveredJob({
      source: JobSource.GREENHOUSE,
      externalId: 'acme-1',
      title: 'Frontend Engineer',
      company: 'Acme Labs',
      location: 'Chicago, IL',
      applicationUrl: 'https://boards.greenhouse.io/acme/jobs/1',
    });
    await repo.upsertDiscoveredJob({
      source: JobSource.LEVER,
      externalId: 'other-1',
      title: 'Backend Engineer',
      company: 'Other Co',
      location: 'Remote',
      applicationUrl: 'https://jobs.lever.co/other/1',
    });

    const useCase = new ListJobs(repo);
    const byCompany = await useCase.execute({ q: 'acme' });
    expect(byCompany.total).toBe(1);
    expect(byCompany.items[0]?.company).toBe('Acme Labs');

    const byLocation = await useCase.execute({ q: 'chicago' });
    expect(byLocation.total).toBe(1);

    const byTitle = await useCase.execute({ q: 'backend' });
    expect(byTitle.total).toBe(1);
    expect(byTitle.items[0]?.title).toBe('Backend Engineer');

    const none = await useCase.execute({ q: 'zzzz-no-match' });
    expect(none.total).toBe(0);
    expect(none.items).toHaveLength(0);
  });
});
