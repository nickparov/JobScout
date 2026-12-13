import { describe, expect, it, vi } from 'vitest';
import { JobDiscoveryService } from '../../../../src/modules/discovery/application/services/JobDiscoveryService.js';
import { JobDeduplicationService } from '../../../../src/platform/job-kernel/application/services/JobDeduplicationService.js';
import { JobFilteringService } from '../../../../src/modules/discovery/application/services/JobFilteringService.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';
import type { IJobDiscoveryAdapter } from '../../../../src/modules/discovery/application/ports/IJobDiscoveryAdapter.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import type { DiscoveredJob } from '../../../../src/platform/job-kernel/domain/entities/Job.js';
import type { JobSearchCriteria } from '../../../../src/modules/discovery/domain/types/JobSearchCriteria.js';
import { DiscoveryError } from '../../../../src/modules/discovery/domain/errors/DiscoveryError.js';
import { DiscoveryErrorCode } from '../../../../src/modules/discovery/domain/enums/DiscoveryErrorCode.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';

const criteria: JobSearchCriteria = {
  keywords: ['Frontend Engineer'],
  location: 'Chicago, IL',
  workplaceTypes: ['REMOTE', 'HYBRID'],
  locationScope: 'CHICAGO_PLUS_US_REMOTE',
  includeNationwideRemote: true,
  includePersonalizedMatches: true,
  includeKeywordSearch: true,
  excludePreviouslyApplied: true,
  excludeExplicitNoSponsorship: true,
  maxResults: 2,
  mcpMinDelayMs: 0,
  mcpMaxDelayMs: 0,
};

class FakeAdapter implements IJobDiscoveryAdapter {
  constructor(
    readonly source: JobSource,
    private readonly jobs: DiscoveredJob[],
    private readonly shouldFail = false
  ) {}
  async *discover(): AsyncIterable<DiscoveredJob> {
    if (this.shouldFail) {
      throw new DiscoveryError(DiscoveryErrorCode.CONNECTION_FAILED, 'boom');
    }
    for (const job of this.jobs) yield job;
  }
}

function makeJob(
  source: JobSource,
  partial: Partial<DiscoveredJob> & Pick<DiscoveredJob, 'title' | 'company' | 'externalId'>
): DiscoveredJob {
  return {
    source,
    location: 'Chicago, IL',
    workplaceType: 'HYBRID',
    applicationUrl: `https://example.com/${source}/${partial.externalId}`,
    ...partial,
  };
}

describe('JobDiscoveryService', () => {
  it('emits summarized progress for semaphore and adapter finish', async () => {
    const jobs = [
      makeJob(JobSource.GREENHOUSE, {
        title: 'Frontend Engineer',
        company: 'A',
        externalId: 'p-1',
      }),
    ];
    const lines: string[] = [];
    const service = new JobDiscoveryService(
      [new FakeAdapter(JobSource.GREENHOUSE, jobs)],
      new InMemoryJobRepository(),
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    await service.discover({
      criteria: { ...criteria, maxResults: 5 },
      persist: true,
      adapterConcurrency: 1,
      onProgress: (line) => lines.push(line),
    });

    expect(lines.some((l) => l.includes('Semaphore wait adapter=GREENHOUSE'))).toBe(
      true
    );
    expect(lines.some((l) => l.includes('Semaphore acquired adapter=GREENHOUSE'))).toBe(
      true
    );
    expect(lines.some((l) => /Adapter GREENHOUSE \w+ done/.test(l))).toBe(true);
    expect(lines.some((l) => l.includes('Discover finished'))).toBe(true);
  });

  it('fans out across adapters and caps newly inserted jobs', async () => {
    const jobs: DiscoveredJob[] = [
      makeJob(JobSource.GREENHOUSE, {
        title: 'Frontend Engineer',
        company: 'A',
        externalId: '1',
      }),
      makeJob(JobSource.GREENHOUSE, {
        title: 'Frontend Engineer',
        company: 'A',
        externalId: '1',
      }),
      makeJob(JobSource.GREENHOUSE, {
        title: 'Frontend Engineer',
        company: 'B',
        externalId: '2',
      }),
      makeJob(JobSource.GREENHOUSE, {
        title: 'Frontend Engineer',
        company: 'C',
        externalId: '3',
      }),
    ];

    const service = new JobDiscoveryService(
      [new FakeAdapter(JobSource.GREENHOUSE, jobs)],
      new InMemoryJobRepository(),
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    const result = await service.discover({ criteria, persist: true });
    expect(result.duplicates).toBe(1);
    expect(result.inserted).toBe(2);
    expect(result.uniqueEligible).toBe(2);
    expect(result.runStatus).toBe('COMPLETED_TARGET_MET');
    expect(result.bySource.GREENHOUSE?.inserted).toBe(2);
  });

  it('continues when one adapter fails', async () => {
    const okJobs = [
      makeJob(JobSource.ASHBY, {
        title: 'Frontend Engineer',
        company: 'Ok',
        externalId: 'ok-1',
      }),
    ];
    const service = new JobDiscoveryService(
      [
        new FakeAdapter(JobSource.LEVER, [], true),
        new FakeAdapter(JobSource.ASHBY, okJobs),
      ],
      new InMemoryJobRepository(),
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    const result = await service.discover({
      criteria: { ...criteria, maxResults: 10 },
      persist: true,
      adapterConcurrency: 2,
    });
    expect(result.inserted).toBe(1);
    expect(result.runStatus).toBe('PARTIAL_FAILURE');
    expect(result.errors[0]).toContain('LEVER');
    expect(result.bySource.ASHBY?.inserted).toBe(1);
  });

  it('does not count rediscoveries toward the insert target or duplicates', async () => {
    const repo = new InMemoryJobRepository();
    const job = makeJob(JobSource.LEVER, {
      title: 'Frontend Engineer',
      company: 'Same',
      externalId: 'same-1',
    });
    await repo.upsertDiscoveredJob(job);
    await repo.updateStatus((await repo.listAll())[0]!.id, JobStatus.SUBMITTED);

    const onJob = vi.fn();
    const service = new JobDiscoveryService(
      [new FakeAdapter(JobSource.LEVER, [job])],
      repo,
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    const result = await service.discover({
      criteria: { ...criteria, maxResults: 10 },
      persist: true,
      onJob,
    });
    expect(result.inserted).toBe(0);
    expect(result.rediscovered).toBe(1);
    expect(result.duplicates).toBe(0);
    expect(onJob).not.toHaveBeenCalled();
    const stored = await repo.listAll();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.status).toBe(JobStatus.SUBMITTED);
  });

  it('persists NEEDS_REVIEW for jobs with applicationUrl and only prints inserts', async () => {
    const repo = new InMemoryJobRepository();
    const onJob = vi.fn();
    const unclear: DiscoveredJob = {
      source: JobSource.ASHBY,
      title: 'Frontend Engineer',
      company: 'Mystery',
      externalId: 'nr-1',
      workplaceType: 'REMOTE',
      applicationUrl: 'https://example.com/ashby/nr-1',
    };
    // Force NEEDS_REVIEW via nationwide off + empty location
    const service = new JobDiscoveryService(
      [new FakeAdapter(JobSource.ASHBY, [unclear])],
      repo,
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    const result = await service.discover({
      criteria: { ...criteria, maxResults: 10, includeNationwideRemote: false },
      persist: true,
      onJob,
    });

    expect(result.inserted).toBe(1);
    expect(result.needsReview).toBe(1);
    expect(onJob).toHaveBeenCalledOnce();
    expect(onJob.mock.calls[0]?.[0]?.status).toBe(JobStatus.NEEDS_REVIEW);
    const stored = await repo.listAll();
    expect(stored[0]?.status).toBe(JobStatus.NEEDS_REVIEW);
  });

  it('soft-stops zero-insert sources at retrieve cap then deepens the same iterator', async () => {
    const many: DiscoveredJob[] = Array.from({ length: 250 }, (_, i) =>
      makeJob(JobSource.SMARTRECRUITERS, {
        title: 'Unrelated Title',
        company: `Co${i}`,
        externalId: `sr-${i}`,
        location: 'Europe',
        workplaceType: 'REMOTE',
      })
    );
    const filler = makeJob(JobSource.GREENHOUSE, {
      title: 'Frontend Engineer',
      company: 'Fill',
      externalId: 'gh-1',
    });

    const lines: string[] = [];
    const srAdapter = new FakeAdapter(JobSource.SMARTRECRUITERS, many);
    const discoverSpy = vi.spyOn(srAdapter, 'discover');

    const service = new JobDiscoveryService(
      [srAdapter, new FakeAdapter(JobSource.GREENHOUSE, [filler])],
      new InMemoryJobRepository(),
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    // softCeiling = ceil(10/2)=5; retrieveCap = max(100, 200)=200
    const result = await service.discover({
      criteria: { ...criteria, maxResults: 10 },
      persist: true,
      adapterConcurrency: 2,
      onProgress: (line) => lines.push(line),
    });

    expect(result.bySource.SMARTRECRUITERS?.inserted).toBe(0);
    expect(
      lines.some((l) =>
        l.includes('SMARTRECRUITERS soft-stop: retrieved=200 with 0 inserts')
      )
    ).toBe(true);
    expect(lines.some((l) => l.includes('Deepen continue adapters='))).toBe(true);
    // Deepen continues the held iterator — full stream drained, no second discover().
    expect(result.bySource.SMARTRECRUITERS?.retrieved).toBe(250);
    expect(discoverSpy).toHaveBeenCalledTimes(1);
  });

  it('deepens past zero-insert cap to insert a later eligible job without re-calling discover', async () => {
    const rejects: DiscoveredJob[] = Array.from({ length: 100 }, (_, i) =>
      makeJob(JobSource.GREENHOUSE, {
        title: 'Unrelated Title',
        company: `Bad${i}`,
        externalId: `bad-${i}`,
        location: 'Europe',
        workplaceType: 'REMOTE',
      })
    );
    const winner = makeJob(JobSource.GREENHOUSE, {
      title: 'Frontend Engineer',
      company: 'Good',
      externalId: 'good-1',
    });
    const adapter = new FakeAdapter(JobSource.GREENHOUSE, [...rejects, winner]);
    const discoverSpy = vi.spyOn(adapter, 'discover');
    const lines: string[] = [];

    // Second adapter so softCeiling=1 and retrieveCap=100 (not softCeiling=maxResults).
    const fillerAdapter = new FakeAdapter(JobSource.LEVER, [
      makeJob(JobSource.LEVER, {
        title: 'Unrelated Title',
        company: 'L',
        externalId: 'lever-bad',
        location: 'Europe',
        workplaceType: 'REMOTE',
      }),
    ]);

    const service = new JobDiscoveryService(
      [adapter, fillerAdapter],
      new InMemoryJobRepository(),
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    const result = await service.discover({
      criteria: { ...criteria, maxResults: 1 },
      persist: true,
      adapterConcurrency: 2,
      onProgress: (line) => lines.push(line),
    });

    expect(discoverSpy).toHaveBeenCalledTimes(1);
    expect(
      lines.some((l) => l.includes('GREENHOUSE soft-stop: retrieved=100 with 0 inserts'))
    ).toBe(true);
    expect(lines.some((l) => l.includes('Deepen continue'))).toBe(true);
    expect(result.bySource.GREENHOUSE?.inserted).toBe(1);
    expect(result.inserted).toBe(1);
    expect(result.runStatus).toBe('COMPLETED_TARGET_MET');
  });

  it('does not overshoot maxResults under concurrent adapters', async () => {
    const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

    class SlowPersistRepo extends InMemoryJobRepository {
      override async upsertDiscoveredJob(
        job: DiscoveredJob,
        options?: { preferredStatus?: JobStatus }
      ) {
        await delay(25);
        return super.upsertDiscoveredJob(job, options);
      }
    }

    const makeMany = (source: JobSource, count: number) =>
      Array.from({ length: count }, (_, i) =>
        makeJob(source, {
          title: 'Frontend Engineer',
          company: `${source}-${i}`,
          externalId: `${source}-${i}`,
        })
      );

    const service = new JobDiscoveryService(
      [
        new FakeAdapter(JobSource.GREENHOUSE, makeMany(JobSource.GREENHOUSE, 20)),
        new FakeAdapter(JobSource.LEVER, makeMany(JobSource.LEVER, 20)),
        new FakeAdapter(JobSource.ASHBY, makeMany(JobSource.ASHBY, 20)),
      ],
      new SlowPersistRepo(),
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    const result = await service.discover({
      criteria: { ...criteria, maxResults: 10 },
      persist: true,
      adapterConcurrency: 3,
    });

    expect(result.inserted).toBe(10);
    expect(result.inserted).toBeLessThanOrEqual(10);
    expect(result.runStatus).toBe('COMPLETED_TARGET_MET');
  });

  it('preserves cancellation', async () => {
    const ac = new AbortController();
    class SlowAdapter implements IJobDiscoveryAdapter {
      readonly source = JobSource.GREENHOUSE;
      async *discover(): AsyncIterable<DiscoveredJob> {
        ac.abort();
        yield makeJob(JobSource.GREENHOUSE, {
          title: 'Frontend Engineer',
          company: 'A',
          externalId: '1',
        });
        yield makeJob(JobSource.GREENHOUSE, {
          title: 'Frontend Engineer',
          company: 'B',
          externalId: '2',
        });
      }
    }

    const service = new JobDiscoveryService(
      [new SlowAdapter()],
      new InMemoryJobRepository(),
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    const result = await service.discover({
      criteria: { ...criteria, maxResults: 10 },
      signal: ac.signal,
      persist: false,
    });
    expect(result.runStatus).toBe('CANCELLED');
  });
});
