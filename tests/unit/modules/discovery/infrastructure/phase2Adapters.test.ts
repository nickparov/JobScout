import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { JobSource } from '../../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import type { JobSearchCriteria } from '../../../../../src/modules/discovery/domain/types/JobSearchCriteria.js';
import type { ICompanyBoardRegistry } from '../../../../../src/modules/discovery/application/ports/ICompanyBoardRegistry.js';
import { createApp } from '../../../../../src/composition-root.js';
import { mapWorkdayJob } from '../../../../../src/modules/discovery/infrastructure/adapters/workday/WorkdayMapper.js';
import { WorkdayDiscoveryAdapter } from '../../../../../src/modules/discovery/infrastructure/adapters/workday/WorkdayDiscoveryAdapter.js';
import { mapWorkableJob } from '../../../../../src/modules/discovery/infrastructure/adapters/workable/WorkableMapper.js';
import { WorkableDiscoveryAdapter } from '../../../../../src/modules/discovery/infrastructure/adapters/workable/WorkableDiscoveryAdapter.js';
import { mapRipplingJob } from '../../../../../src/modules/discovery/infrastructure/adapters/rippling/RipplingMapper.js';
import { RipplingDiscoveryAdapter } from '../../../../../src/modules/discovery/infrastructure/adapters/rippling/RipplingDiscoveryAdapter.js';

function loadFixture<T>(name: string): T {
  return JSON.parse(
    readFileSync(join(process.cwd(), 'tests/fixtures', name), 'utf8')
  ) as T;
}

const criteria: JobSearchCriteria = {
  keywords: ['Frontend Engineer'],
  location: 'Chicago, IL',
  workplaceTypes: ['REMOTE', 'HYBRID'],
  locationScope: 'CHICAGO_PLUS_US_REMOTE',
  includeNationwideRemote: false,
  includePersonalizedMatches: true,
  includeKeywordSearch: true,
  excludePreviouslyApplied: true,
  excludeExplicitNoSponsorship: true,
  maxResults: 10,
  maxPagesPerQuery: 1,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Workday mapper', () => {
  it('maps detail externalUrl as direct application destination', () => {
    const search = loadFixture<{ jobPostings: Array<Record<string, unknown>> }>(
      'workday-search.json'
    );
    const detail = loadFixture<{ jobPostingInfo: Record<string, unknown> }>(
      'workday-detail.json'
    );
    const mapped = mapWorkdayJob({
      dto: search.jobPostings[0] as never,
      employerName: 'NVIDIA',
      tenant: 'nvidia',
      host: 'nvidia.wd5.myworkdayjobs.com',
      careerSite: 'NVIDIAExternalCareerSite',
      detail: detail.jobPostingInfo as never,
    });
    expect(mapped?.source).toBe(JobSource.WORKDAY);
    expect(mapped?.externalId).toBe('nvidia:JR100');
    expect(mapped?.applicationUrl).toContain('myworkdayjobs.com');
    expect(mapped?.applicationDestination).toBe('direct');
  });

  it('builds URL from externalPath when detail missing', () => {
    const search = loadFixture<{ jobPostings: Array<Record<string, unknown>> }>(
      'workday-search.json'
    );
    const mapped = mapWorkdayJob({
      dto: search.jobPostings[1] as never,
      employerName: 'NVIDIA',
      tenant: 'nvidia',
      host: 'nvidia.wd5.myworkdayjobs.com',
      careerSite: 'NVIDIAExternalCareerSite',
    });
    expect(mapped?.applicationUrl).toContain('/job/Remote/Frontend-Engineer_JR101');
  });
});

describe('Workable mapper', () => {
  it('maps listing URL when linkout absent', () => {
    const payload = loadFixture<{ jobs: Array<Record<string, unknown>> }>(
      'workable-search.json'
    );
    const mapped = mapWorkableJob(payload.jobs[0] as never);
    expect(mapped?.source).toBe(JobSource.WORKABLE);
    expect(mapped?.applicationDestination).toBe('listing');
    expect(mapped?.applicationUrl).toContain('jobs.workable.com');
    expect(mapped?.workplaceType).toBe('REMOTE');
  });

  it('prefers linkoutUrl as direct', () => {
    const mapped = mapWorkableJob({
      id: '1',
      title: 'Engineer',
      company: { title: 'Co' },
      url: 'https://jobs.workable.com/view/x',
      linkoutUrl: 'https://boards.greenhouse.io/co/jobs/1',
    });
    expect(mapped?.applicationDestination).toBe('direct');
    expect(mapped?.applicationUrl).toContain('greenhouse');
  });
});

describe('Rippling mapper', () => {
  it('maps board job with direct ATS URL', () => {
    const payload = loadFixture<{ items: Array<Record<string, unknown>> }>(
      'rippling-board.json'
    );
    const mapped = mapRipplingJob(payload.items[0] as never, 'Rippling');
    expect(mapped?.source).toBe(JobSource.RIPPLING);
    expect(mapped?.applicationDestination).toBe('direct');
    expect(mapped?.workplaceType).toBe('HYBRID');
  });

  it('returns null without id/title', () => {
    expect(mapRipplingJob({ id: 'x' }, 'Co')).toBeNull();
  });
});

describe('Phase 2 adapters (mocked HTTP)', () => {
  it('Workable yields jobs from search pages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => loadFixture('workable-search.json'),
      }))
    );
    const adapter = new WorkableDiscoveryAdapter({
      timeoutMs: 5_000,
      pageDelayMs: 0,
      enrichDetails: false,
    });
    const jobs = [];
    for await (const job of adapter.discover(criteria)) jobs.push(job);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.company).toBe('Example Co');
  });

  it('Rippling continues after board soft failure', async () => {
    const registry: ICompanyBoardRegistry = {
      listAll: () => [],
      listByAts: () => [],
      listActiveByAts: () => [
        {
          atsType: 'rippling',
          boardIdentifier: 'dead',
          employerName: 'Dead',
          active: true,
        },
        {
          atsType: 'rippling',
          boardIdentifier: 'rippling',
          employerName: 'Rippling',
          active: true,
        },
      ],
      markInactive: () => undefined,
      markValidated: () => undefined,
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/board/dead/')) {
          const err = new Error('timeout');
          err.name = 'AbortError';
          throw err;
        }
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: async () => loadFixture('rippling-board.json'),
        };
      })
    );

    const adapter = new RipplingDiscoveryAdapter(registry, {
      timeoutMs: 1_000,
      boardDelayMs: 0,
    });
    const jobs = [];
    for await (const job of adapter.discover(criteria)) jobs.push(job);
    expect(jobs.some((j) => j.company === 'Rippling')).toBe(true);
  });

  it('Workday maps search+detail for active boards', async () => {
    const registry: ICompanyBoardRegistry = {
      listAll: () => [],
      listByAts: () => [],
      listActiveByAts: () => [
        {
          atsType: 'workday',
          boardIdentifier: 'nvidia',
          employerName: 'NVIDIA',
          host: 'nvidia.wd5.myworkdayjobs.com',
          careerSite: 'NVIDIAExternalCareerSite',
          active: true,
        },
      ],
      markInactive: () => undefined,
      markValidated: () => undefined,
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          return {
            ok: true,
            status: 200,
            headers: { get: () => null },
            json: async () => loadFixture('workday-search.json'),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: async () => loadFixture('workday-detail.json'),
        };
      })
    );

    const adapter = new WorkdayDiscoveryAdapter(registry, {
      timeoutMs: 5_000,
      boardDelayMs: 0,
      maxPagesPerBoard: 1,
      enrichDetails: true,
    });
    const jobs = [];
    for await (const job of adapter.discover(criteria)) jobs.push(job);
    expect(jobs.length).toBeGreaterThanOrEqual(1);
    expect(jobs[0]?.source).toBe(JobSource.WORKDAY);
  });
});

describe('composition registration', () => {
  it('registers Workday, Workable, and Rippling adapters', async () => {
    const app = await createApp({ JOB_REPO: 'memory' });
    const sources = app.discoveryAdapters.map((a) => a.source);
    expect(sources).toContain(JobSource.WORKDAY);
    expect(sources).toContain(JobSource.WORKABLE);
    expect(sources).toContain(JobSource.RIPPLING);
    expect(sources).not.toContain(JobSource.ADZUNA);
    expect(sources).toHaveLength(10);
  });
});
