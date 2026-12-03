import { describe, expect, it, vi } from 'vitest';
import { JobSource } from '../../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import type { JobSearchCriteria } from '../../../../../src/modules/discovery/domain/types/JobSearchCriteria.js';
import type { ICompanyBoardRegistry } from '../../../../../src/modules/discovery/application/ports/ICompanyBoardRegistry.js';
import { GreenhouseDiscoveryAdapter } from '../../../../../src/modules/discovery/infrastructure/adapters/greenhouse/GreenhouseDiscoveryAdapter.js';
import { HimalayasDiscoveryAdapter } from '../../../../../src/modules/discovery/infrastructure/adapters/himalayas/HimalayasDiscoveryAdapter.js';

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

function fakeRegistry(): ICompanyBoardRegistry {
  return {
    listAll: () => [],
    listByAts: () => [],
    listActiveByAts: () => [
      {
        atsType: 'greenhouse',
        boardIdentifier: 'acme',
        employerName: 'Acme',
        active: true,
      },
    ],
    markInactive: () => undefined,
    markValidated: () => undefined,
  };
}

describe('adapter newest-first behavior', () => {
  it('Greenhouse yields jobs sorted by first_published desc', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        jobs: [
          {
            id: 1,
            title: 'Older Frontend Engineer',
            absolute_url: 'https://example.com/1',
            first_published: '2026-01-01T00:00:00Z',
            location: { name: 'Chicago, IL' },
          },
          {
            id: 2,
            title: 'Newer Frontend Engineer',
            absolute_url: 'https://example.com/2',
            first_published: '2026-11-01T00:00:00Z',
            location: { name: 'Chicago, IL' },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new GreenhouseDiscoveryAdapter(fakeRegistry(), { boardDelayMs: 0 });
    const jobs = [];
    for await (const job of adapter.discover(criteria)) {
      jobs.push(job);
    }

    expect(jobs.map((job) => job.externalId)).toEqual(['2', '1']);
    vi.unstubAllGlobals();
  });

  it('Himalayas uses search endpoint with sort=recent', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ jobs: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new HimalayasDiscoveryAdapter({ pageDelayMs: 0 });
    for await (const _job of adapter.discover(criteria)) {
      // drain
    }

    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? '');
    expect(calledUrl).toContain('himalayas.app/jobs/api/search');
    expect(calledUrl).toContain('sort=recent');
    expect(calledUrl).toContain('q=Frontend+Engineer');
    vi.unstubAllGlobals();
  });
});
