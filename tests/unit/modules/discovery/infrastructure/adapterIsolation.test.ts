import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ICompanyBoardRegistry } from '../../../../../src/modules/discovery/application/ports/ICompanyBoardRegistry.js';
import type { IJobDiscoveryAdapter } from '../../../../../src/modules/discovery/application/ports/IJobDiscoveryAdapter.js';
import { JobDiscoveryService } from '../../../../../src/modules/discovery/application/services/JobDiscoveryService.js';
import { JobDeduplicationService } from '../../../../../src/platform/job-kernel/application/services/JobDeduplicationService.js';
import { JobFilteringService } from '../../../../../src/modules/discovery/application/services/JobFilteringService.js';
import type { DiscoveredJob } from '../../../../../src/platform/job-kernel/domain/entities/Job.js';
import { DiscoveryErrorCode } from '../../../../../src/modules/discovery/domain/enums/DiscoveryErrorCode.js';
import { JobSource } from '../../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { DiscoveryError } from '../../../../../src/modules/discovery/domain/errors/DiscoveryError.js';
import type { JobSearchCriteria } from '../../../../../src/modules/discovery/domain/types/JobSearchCriteria.js';
import { GreenhouseDiscoveryAdapter } from '../../../../../src/modules/discovery/infrastructure/adapters/greenhouse/GreenhouseDiscoveryAdapter.js';
import { InMemoryJobRepository } from '../../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';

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
  maxResults: 10,
  maxPagesPerQuery: 1,
};

function registryWith(boards: string[]): ICompanyBoardRegistry {
  return {
    listAll: () => [],
    listByAts: () => [],
    listActiveByAts: () =>
      boards.map((boardIdentifier) => ({
        atsType: 'greenhouse' as const,
        boardIdentifier,
        employerName: boardIdentifier,
        active: true,
      })),
    markInactive: () => undefined,
    markValidated: () => undefined,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('adapter isolation', () => {
  it('Greenhouse continues to next board after a timeout on one board', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/boards/dead/')) {
          throw new DiscoveryError(
            DiscoveryErrorCode.REQUEST_TIMEOUT,
            'Request timed out for dead board',
            { retryable: true }
          );
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            jobs: [
              {
                id: 99,
                title: 'Frontend Engineer',
                absolute_url: 'https://example.com/alive/99',
                first_published: '2026-11-01T00:00:00Z',
                location: { name: 'Chicago, IL' },
                company_name: 'Alive',
              },
            ],
          }),
        };
      })
    );

    const adapter = new GreenhouseDiscoveryAdapter(registryWith(['dead', 'alive']), {
      boardDelayMs: 0,
      timeoutMs: 1_000,
    });

    const jobs: DiscoveredJob[] = [];
    for await (const job of adapter.discover(criteria)) {
      jobs.push(job);
    }

    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.company).toBe('Alive');
  });

  it('one adapter timeout still allows another adapter to insert', async () => {
    class FailingAdapter implements IJobDiscoveryAdapter {
      readonly source = JobSource.ADZUNA;
      async *discover(): AsyncIterable<DiscoveredJob> {
        throw new DiscoveryError(
          DiscoveryErrorCode.REQUEST_TIMEOUT,
          'Request timed out for adzuna',
          { retryable: true }
        );
      }
    }

    class OkAdapter implements IJobDiscoveryAdapter {
      readonly source = JobSource.ASHBY;
      async *discover(): AsyncIterable<DiscoveredJob> {
        yield {
          source: JobSource.ASHBY,
          externalId: 'ok-1',
          title: 'Frontend Engineer',
          company: 'OkCo',
          location: 'Chicago, IL',
          workplaceType: 'HYBRID',
          applicationUrl: 'https://example.com/ok-1',
        };
      }
    }

    const service = new JobDiscoveryService(
      [new FailingAdapter(), new OkAdapter()],
      new InMemoryJobRepository(),
      new JobFilteringService(),
      new JobDeduplicationService()
    );

    const result = await service.discover({
      criteria,
      persist: true,
      adapterConcurrency: 2,
    });

    expect(result.inserted).toBe(1);
    expect(result.runStatus).toBe('PARTIAL_FAILURE');
    expect(result.errors.some((entry) => entry.includes('ADZUNA'))).toBe(true);
    expect(result.bySource.ASHBY?.inserted).toBe(1);
  });
});
