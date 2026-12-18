import { describe, expect, it, vi } from 'vitest';
import type {
  AutoApplyCredits,
  AutoApplyMatchCandidate,
  AutoApplyPreflight,
  AutoApplySubmitResult,
  IAutoApplyAdapter,
  ListMatchesPage,
  ListSearchFilters,
  ListSearchPage,
  TrackerStatus,
} from '../../../../src/modules/autoApply/application/ports/IAutoApplyAdapter.js';
import { AutoApplySimplifyJobs } from '../../../../src/modules/autoApply/application/use-cases/AutoApplySimplifyJobs.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import { AutoApplyError, AutoApplyErrorCode } from '../../../../src/modules/autoApply/domain/errors/AutoApplyError.js';
import { AbortedError } from '../../../../src/platform/util/AbortedError.js';
import type { AutoApplySearchCriteria } from '../../../../src/modules/autoApply/domain/types/AutoApplySearchCriteria.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';

function candidate(
  overrides: Partial<AutoApplyMatchCandidate> & Pick<AutoApplyMatchCandidate, 'postingId'>
): AutoApplyMatchCandidate {
  return {
    title: 'Senior Frontend Engineer',
    company: 'Acme',
    autoApplyEnabled: true,
    url: `https://simplify.jobs/p/${overrides.postingId}`,
    ...overrides,
  };
}

function basePreflight(overrides: Partial<AutoApplyPreflight> = {}): AutoApplyPreflight {
  return {
    complete: true,
    missingFields: [],
    requiredFields: [],
    credits: { available: 50, total: 50 },
    resumeId: 'resume-1',
    settings: { tailor: false },
    ...overrides,
  };
}

const baseCriteria: AutoApplySearchCriteria = {
  keywords: ['Senior Frontend Engineer', 'React Developer'],
  location: 'Chicago, IL',
  workplaceTypes: ['REMOTE', 'HYBRID'],
  includeKeywordSearch: true,
  excludePreviouslyApplied: true,
};

class FakeAdapter implements IAutoApplyAdapter {
  preflightResult = basePreflight();
  creditsResult: AutoApplyCredits = { available: 50, total: 50 };
  pages: ListMatchesPage[] = [];
  searchPagesByQuery = new Map<string, ListSearchPage[]>();
  searchCalls: ListSearchFilters[] = [];
  tracker = new Map<string, TrackerStatus>();
  submitImpl: (postingId: string) => Promise<AutoApplySubmitResult> = async (postingId) => ({
    submissionId: `sub-${postingId}`,
    postingId,
    status: 'SUBMITTED',
    applicationUrl: `https://simplify.jobs/applications/${postingId}`,
  });
  confirmCalls: Array<{ submissionId: string; token: string }> = [];
  paceCalls = 0;
  paceImpl: () => Promise<void> = async () => {
    this.paceCalls += 1;
  };

  async resolveTools(): Promise<void> {}

  async preflight(): Promise<AutoApplyPreflight> {
    return this.preflightResult;
  }

  async getCredits(): Promise<AutoApplyCredits> {
    return this.creditsResult;
  }

  async listMatchCandidates(): Promise<ListMatchesPage> {
    return this.pages.shift() ?? { items: [] };
  }

  async listSearchCandidates(filters: ListSearchFilters): Promise<ListSearchPage> {
    this.searchCalls.push(filters);
    const queue = this.searchPagesByQuery.get(filters.query) ?? [];
    return queue.shift() ?? { items: [], nextOffset: null };
  }

  async getTrackerStatus(postingId: string): Promise<TrackerStatus> {
    return this.tracker.get(postingId) ?? null;
  }

  async submit(postingId: string): Promise<AutoApplySubmitResult> {
    return this.submitImpl(postingId);
  }

  async confirmPending(submissionId: string, token: string): Promise<AutoApplySubmitResult> {
    this.confirmCalls.push({ submissionId, token });
    return {
      submissionId,
      postingId: null,
      status: 'SUBMITTED',
      applicationUrl: 'https://simplify.jobs/applications/confirmed',
    };
  }

  async pace(): Promise<void> {
    await this.paceImpl();
  }
}

/** Adapter without listSearchCandidates (optional method missing). */
class NoSearchAdapter implements IAutoApplyAdapter {
  inner = new FakeAdapter();

  async resolveTools(): Promise<void> {
    return this.inner.resolveTools();
  }
  async preflight(): Promise<AutoApplyPreflight> {
    return this.inner.preflight();
  }
  async getCredits(): Promise<AutoApplyCredits> {
    return this.inner.getCredits();
  }
  async listMatchCandidates(): Promise<ListMatchesPage> {
    return this.inner.listMatchCandidates();
  }
  async getTrackerStatus(postingId: string): Promise<TrackerStatus> {
    return this.inner.getTrackerStatus(postingId);
  }
  async submit(postingId: string): Promise<AutoApplySubmitResult> {
    return this.inner.submit(postingId);
  }
  async confirmPending(submissionId: string, token: string): Promise<AutoApplySubmitResult> {
    return this.inner.confirmPending(submissionId, token);
  }
  async pace(): Promise<void> {
    return this.inner.pace();
  }
}

const baseOpts = {
  jobsNum: 5,
  mcpMinDelayMs: 0,
  mcpMaxDelayMs: 0,
  runTimeoutMs: 0,
  criteria: baseCriteria,
};

describe('AutoApplySimplifyJobs', () => {
  it('skips non-auto-apply, tracker APPLIED, and local SUBMITTED; stops at jobsnum', async () => {
    const adapter = new FakeAdapter();
    const repo = new InMemoryJobRepository();

    await repo.upsertDiscoveredJob({
      source: JobSource.SIMPLIFY,
      externalId: 'already-local',
      title: 'Existing',
      company: 'LocalCo',
    });
    const existing = (await repo.listAll())[0]!;
    await repo.updateStatus(existing.id, JobStatus.SUBMITTED);

    adapter.tracker.set('applied-remote', 'APPLIED');
    adapter.pages = [
      {
        items: [
          candidate({ postingId: 'no-aa', autoApplyEnabled: false }),
          candidate({ postingId: 'applied-remote' }),
          candidate({ postingId: 'already-local' }),
          candidate({ postingId: 'ok-1' }),
          candidate({ postingId: 'ok-2' }),
          candidate({ postingId: 'ok-3' }),
        ],
      },
    ];

    const useCase = new AutoApplySimplifyJobs(adapter, repo);
    const result = await useCase.execute({ ...baseOpts, jobsNum: 2 });

    expect(result.submitted).toBe(2);
    expect(result.skipped).toBe(3);
    expect(result.target).toBe(2);
    expect(result.stoppedReason).toBe('target_reached');
  });

  it('caps target by available credits', async () => {
    const adapter = new FakeAdapter();
    adapter.preflightResult = basePreflight({
      credits: { available: 1, total: 10 },
    });
    adapter.pages = [
      {
        items: [candidate({ postingId: 'a' }), candidate({ postingId: 'b' })],
      },
    ];
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({ ...baseOpts, jobsNum: 30 });
    expect(result.target).toBe(1);
    expect(result.submitted).toBe(1);
    expect(result.stoppedReason).toBe('target_reached');
  });

  it('returns feed_exhausted when matches run out and search is unavailable', async () => {
    const adapter = new NoSearchAdapter();
    adapter.inner.pages = [{ items: [candidate({ postingId: 'only' })] }];
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({ ...baseOpts, jobsNum: 10 });
    expect(result.submitted).toBe(1);
    expect(result.stoppedReason).toBe('feed_exhausted');
    expect(result.limitations.some((l) => /search_jobs unavailable/i.test(l))).toBe(true);
  });

  it('falls back to search_jobs after matches exhaust and reaches target', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [candidate({ postingId: 'match-1' })] }];
    adapter.searchPagesByQuery.set('Senior Frontend Engineer', [
      {
        items: [
          candidate({ postingId: 'search-1', title: 'Senior Frontend Engineer' }),
          candidate({ postingId: 'search-2', title: 'Senior Frontend Engineer' }),
        ],
        nextOffset: null,
      },
    ]);

    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({ ...baseOpts, jobsNum: 3 });

    expect(result.submitted).toBe(3);
    expect(result.stoppedReason).toBe('target_reached');
    expect(result.limitations).toContain('Switched to search_jobs fallback');
    expect(adapter.searchCalls.length).toBeGreaterThan(0);
  });

  it('returns feed_exhausted when matches and search are both empty', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [] }];
    adapter.searchPagesByQuery.set('Senior Frontend Engineer', [
      { items: [], nextOffset: null },
    ]);
    adapter.searchPagesByQuery.set('React Developer', [{ items: [], nextOffset: null }]);

    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({ ...baseOpts, jobsNum: 5 });

    expect(result.submitted).toBe(0);
    expect(result.stoppedReason).toBe('feed_exhausted');
    expect(result.limitations).toContain('Switched to search_jobs fallback');
  });

  it('skips search results with irrelevant titles and auto_apply_disabled', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [] }];
    adapter.searchPagesByQuery.set('Senior Frontend Engineer', [
      {
        items: [
          candidate({
            postingId: 'bad-title',
            title: 'Growth Marketing Manager',
          }),
          candidate({
            postingId: 'no-aa',
            title: 'Frontend Engineer',
            autoApplyEnabled: false,
          }),
          candidate({
            postingId: 'ok',
            title: 'Frontend Engineer',
          }),
        ],
        nextOffset: null,
      },
    ]);

    const onEvent = vi.fn();
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({ ...baseOpts, jobsNum: 1, onEvent });

    expect(result.submitted).toBe(1);
    expect(result.stoppedReason).toBe('target_reached');
    const skipReasons = onEvent.mock.calls
      .map((c) => c[0])
      .filter((e: { type: string }) => e.type === 'skip')
      .map((e: { reason: string }) => e.reason);
    expect(skipReasons).toContain('title_level_excluded');
    expect(skipReasons).toContain('auto_apply_disabled');
  });

  it('rotates keywords after offset pagination ends', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [] }];
    adapter.searchPagesByQuery.set('Senior Frontend Engineer', [
      {
        items: [candidate({ postingId: 'kw1', title: 'Senior Frontend Engineer' })],
        nextOffset: null,
      },
    ]);
    adapter.searchPagesByQuery.set('React Developer', [
      {
        items: [candidate({ postingId: 'kw2', title: 'React Developer' })],
        nextOffset: null,
      },
    ]);

    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({ ...baseOpts, jobsNum: 2 });

    expect(result.submitted).toBe(2);
    expect(result.stoppedReason).toBe('target_reached');
    const queries = adapter.searchCalls.map((c) => c.query);
    expect(queries).toContain('Senior Frontend Engineer');
    expect(queries).toContain('React Developer');
  });

  it('skips search fallback when includeKeywordSearch is false', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [candidate({ postingId: 'only' })] }];
    adapter.searchPagesByQuery.set('Senior Frontend Engineer', [
      {
        items: [candidate({ postingId: 'should-not-run' })],
        nextOffset: null,
      },
    ]);

    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({
      ...baseOpts,
      jobsNum: 10,
      criteria: { ...baseCriteria, includeKeywordSearch: false },
    });

    expect(result.submitted).toBe(1);
    expect(result.stoppedReason).toBe('feed_exhausted');
    expect(adapter.searchCalls).toHaveLength(0);
    expect(
      result.limitations.some((l) => /includeKeywordSearch=false/i.test(l))
    ).toBe(true);
  });

  it('stops with credits_exhausted when submit reports no credits', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [
      {
        items: [candidate({ postingId: 'a' }), candidate({ postingId: 'b' })],
      },
    ];
    adapter.submitImpl = async () => {
      throw new Error('No Autopilot credits remaining');
    };
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({ ...baseOpts, jobsNum: 5 });
    expect(result.stoppedReason).toBe('credits_exhausted');
    expect(result.failed).toBe(1);
    expect(result.submitted).toBe(0);
  });

  it('returns cancelled with summary when abort signal fires before work', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [candidate({ postingId: 'a' })] }];
    const ac = new AbortController();
    ac.abort();
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({
      ...baseOpts,
      signal: ac.signal,
    });
    expect(result.stoppedReason).toBe('cancelled');
    expect(result.submitted).toBe(0);
  });

  it('returns cancelled when pace throws AbortedError', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [candidate({ postingId: 'a' })] }];
    adapter.paceImpl = async () => {
      throw new AbortedError('Cancelled during wait');
    };
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute(baseOpts);
    expect(result.stoppedReason).toBe('cancelled');
  });

  it('returns run_timeout when deadline aborts the run', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [candidate({ postingId: 'a' })] }];
    adapter.paceImpl = async () => {
      await new Promise((r) => setTimeout(r, 50));
    };
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({
      ...baseOpts,
      runTimeoutMs: 1,
    });
    expect(result.stoppedReason).toBe('run_timeout');
  });

  it('hits safety_limit on maxConsecutiveSkips', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [
      {
        items: Array.from({ length: 5 }, (_, i) =>
          candidate({ postingId: `skip-${i}`, autoApplyEnabled: false })
        ),
      },
    ];
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({
      ...baseOpts,
      jobsNum: 10,
      maxConsecutiveSkips: 3,
    });
    expect(result.stoppedReason).toBe('safety_limit');
    expect(result.skipped).toBeGreaterThanOrEqual(3);
  });

  it('confirms pending action tokens', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [candidate({ postingId: 'pending-1' })] }];
    adapter.submitImpl = async (postingId) => ({
      submissionId: 'sub-pending',
      postingId,
      status: 'PENDING_CONFIRMATION',
      pendingActionToken: 'token-1',
    });

    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    const result = await useCase.execute({ ...baseOpts, jobsNum: 1 });

    expect(result.submitted).toBe(1);
    expect(adapter.confirmCalls).toEqual([
      { submissionId: 'sub-pending', token: 'token-1' },
    ]);
  });

  it('aborts when profile incomplete', async () => {
    const adapter = new FakeAdapter();
    adapter.preflightResult = basePreflight({
      complete: false,
      missingFields: ['phone', 'resume'],
    });
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    await expect(useCase.execute(baseOpts)).rejects.toMatchObject({
      code: AutoApplyErrorCode.PROFILE_INCOMPLETE,
    } satisfies Partial<AutoApplyError>);
  });

  it('aborts when credits are zero', async () => {
    const adapter = new FakeAdapter();
    adapter.preflightResult = basePreflight({
      credits: { available: 0, total: 10 },
    });
    const useCase = new AutoApplySimplifyJobs(adapter, new InMemoryJobRepository());
    await expect(useCase.execute(baseOpts)).rejects.toMatchObject({
      code: AutoApplyErrorCode.NO_CREDITS,
    });
  });

  it('marks ABORTED on submit failure and continues', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [
      {
        items: [candidate({ postingId: 'bad' }), candidate({ postingId: 'good' })],
      },
    ];
    adapter.submitImpl = async (postingId) => {
      if (postingId === 'bad') {
        return {
          submissionId: 'sub-bad',
          postingId,
          status: 'FAILED',
          failureReason: 'form error',
        };
      }
      return {
        submissionId: 'sub-good',
        postingId,
        status: 'SUBMITTED',
      };
    };

    const repo = new InMemoryJobRepository();
    const useCase = new AutoApplySimplifyJobs(adapter, repo);
    const onEvent = vi.fn();
    const result = await useCase.execute({
      ...baseOpts,
      jobsNum: 2,
      onEvent,
    });

    expect(result.failed).toBe(1);
    expect(result.submitted).toBe(1);
    const aborted = await repo.findByStatus(JobStatus.ABORTED);
    expect(aborted).toHaveLength(1);
    expect(aborted[0]?.externalId).toBe('bad');
  });

  it('skips Junior/Intern and React Native candidates in search fallback while accepting Node.js', async () => {
    const adapter = new FakeAdapter();
    adapter.pages = [{ items: [] }];
    adapter.searchPagesByQuery.set('Frontend Engineer', [
      {
        items: [
          candidate({ postingId: 'jr-1', title: 'Junior Full Stack Engineer' }),
          candidate({ postingId: 'rn-1', title: 'Senior React Native Engineer' }),
          candidate({ postingId: 'node-1', title: 'Senior Node.js Engineer' }),
        ],
        nextOffset: null,
      },
    ]);

    const repo = new InMemoryJobRepository();
    const useCase = new AutoApplySimplifyJobs(adapter, repo);
    const result = await useCase.execute({
      ...baseOpts,
      jobsNum: 1,
      criteria: {
        ...baseOpts.criteria,
        keywords: ['Frontend Engineer'],
      },
    });

    expect(result.submitted).toBe(1);
    expect(result.skipped).toBe(2);
    const submitted = await repo.findByStatus(JobStatus.SUBMITTED);
    expect(submitted.map((j) => j.externalId)).toEqual(['node-1']);
  });
});

describe('exitCodeForStoppedReason', () => {
  it('maps stop reasons to exit codes', async () => {
    const { exitCodeForStoppedReason } = await import(
      '../../../../src/modules/autoApply/domain/types/AutoApplyResult.js'
    );
    expect(exitCodeForStoppedReason('target_reached')).toBe(0);
    expect(exitCodeForStoppedReason('feed_exhausted')).toBe(0);
    expect(exitCodeForStoppedReason('credits_exhausted')).toBe(0);
    expect(exitCodeForStoppedReason('safety_limit')).toBe(0);
    expect(exitCodeForStoppedReason('pagination_loop')).toBe(0);
    expect(exitCodeForStoppedReason('cancelled')).toBe(130);
    expect(exitCodeForStoppedReason('run_timeout')).toBe(130);
  });
});
