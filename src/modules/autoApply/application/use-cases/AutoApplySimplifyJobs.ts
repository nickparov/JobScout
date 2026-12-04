import { JobSource } from '../../../../platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import { DiscoveryError } from '../../../discovery/domain/errors/DiscoveryError.js';
import { DiscoveryErrorCode } from '../../../discovery/domain/enums/DiscoveryErrorCode.js';
import {
  AutoApplyError,
  AutoApplyErrorCode,
} from '../../domain/errors/AutoApplyError.js';
import type {
  AutoApplyResult,
  AutoApplyStoppedReason,
} from '../../domain/types/AutoApplyResult.js';
import type { AutoApplySearchCriteria } from '../../domain/types/AutoApplySearchCriteria.js';
import type {
  AutoApplyMatchCandidate,
  IAutoApplyAdapter,
  SearchWorkArrangement,
} from '../ports/IAutoApplyAdapter.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import {
  titleHasExcludedLevel,
  titleMatchesTargetRole,
} from '../../../discovery/application/services/JobFilteringService.js';

export interface AutoApplySimplifyJobsOptions {
  jobsNum: number;
  mcpMinDelayMs: number;
  mcpMaxDelayMs: number;
  /** Search filters for the post-matches `search_jobs` fallback. */
  criteria: AutoApplySearchCriteria;
  /** Wall-clock run deadline; 0 disables. */
  runTimeoutMs?: number;
  maxMatchPages?: number;
  maxSearchPages?: number;
  maxConsecutiveSkips?: number;
  maxAttempts?: number;
  signal?: AbortSignal;
  onEvent?: (event: AutoApplyEvent) => void;
}

export type AutoApplyEvent =
  | {
      type: 'skip';
      candidate: AutoApplyMatchCandidate;
      reason: string;
    }
  | {
      type: 'submit';
      candidate: AutoApplyMatchCandidate;
      status: string;
      applicationUrl?: string;
    }
  | {
      type: 'fail';
      candidate: AutoApplyMatchCandidate;
      reason: string;
    };

const DEFAULT_JOBS_NUM = 30;
const DEFAULT_RUN_TIMEOUT_MS = 30 * 60_000;
const DEFAULT_MAX_MATCH_PAGES = 50;
const DEFAULT_MAX_SEARCH_PAGES = 50;
const DEFAULT_MAX_CONSECUTIVE_SKIPS = 100;

type CandidateOutcome =
  | { kind: 'continue' }
  | { kind: 'stop'; reason: AutoApplyStoppedReason };

interface RunCounters {
  submitted: number;
  skipped: number;
  failed: number;
  attempted: number;
  consecutiveSkips: number;
  creditsRemainingEstimate: number;
}

function paceArgs(
  options: AutoApplySimplifyJobsOptions,
  signal?: AbortSignal
): {
  mcpMinDelayMs: number;
  mcpMaxDelayMs: number;
  signal?: AbortSignal;
} {
  return {
    mcpMinDelayMs: options.mcpMinDelayMs,
    mcpMaxDelayMs: options.mcpMaxDelayMs,
    ...(signal ? { signal } : {}),
  };
}

function isAbortLike(error: unknown): boolean {
  if (error instanceof AutoApplyError && error.code === AutoApplyErrorCode.CANCELLED) {
    return true;
  }
  if (error instanceof DiscoveryError && error.code === DiscoveryErrorCode.CANCELLED) {
    return true;
  }
  if (error instanceof Error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return true;
    if (/cancel|aborted|timeout/i.test(error.message)) return true;
  }
  return false;
}

function looksLikeCreditsExhausted(message: string): boolean {
  return /credit|allowance|insufficient.*(balance|quota)|no\s+credits|out\s+of\s+credits/i.test(
    message
  );
}

function resolveAbortReason(
  userSignal: AbortSignal | undefined,
  timedOut: boolean
): AutoApplyStoppedReason {
  if (timedOut && !userSignal?.aborted) return 'run_timeout';
  if (userSignal?.aborted) return 'cancelled';
  return timedOut ? 'run_timeout' : 'cancelled';
}

function mapWorkArrangements(
  criteria: AutoApplySearchCriteria
): SearchWorkArrangement[] {
  const arrangements: SearchWorkArrangement[] = [];
  for (const type of criteria.workplaceTypes) {
    if (type === 'REMOTE') arrangements.push('REMOTE');
    else if (type === 'HYBRID') arrangements.push('HYBRID');
    else if (type === 'ONSITE') arrangements.push('IN_PERSON');
  }
  return arrangements;
}

export class AutoApplySimplifyJobs {
  constructor(
    private readonly adapter: IAutoApplyAdapter,
    private readonly repository: IJobRepository
  ) {}

  async execute(options: AutoApplySimplifyJobsOptions): Promise<AutoApplyResult> {
    const jobsNum = options.jobsNum > 0 ? options.jobsNum : DEFAULT_JOBS_NUM;
    const runTimeoutMs =
      options.runTimeoutMs !== undefined ? options.runTimeoutMs : DEFAULT_RUN_TIMEOUT_MS;
    const maxMatchPages = options.maxMatchPages ?? DEFAULT_MAX_MATCH_PAGES;
    const maxSearchPages = options.maxSearchPages ?? DEFAULT_MAX_SEARCH_PAGES;
    const maxConsecutiveSkips =
      options.maxConsecutiveSkips ?? DEFAULT_MAX_CONSECUTIVE_SKIPS;
    const maxAttempts = options.maxAttempts ?? Math.min(200, Math.max(jobsNum * 5, 50));
    const criteria = options.criteria;
    const limitations: string[] = [];

    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeoutController =
      runTimeoutMs > 0 ? new AbortController() : undefined;
    if (timeoutController && runTimeoutMs > 0) {
      timeoutId = setTimeout(() => {
        timedOut = true;
        timeoutController.abort();
      }, runTimeoutMs);
    }

    const userSignal = options.signal;
    const signals = [userSignal, timeoutController?.signal].filter(
      (s): s is AbortSignal => s !== undefined
    );
    const signal =
      signals.length === 0
        ? undefined
        : signals.length === 1
          ? signals[0]
          : AbortSignal.any(signals);

    const clearDeadline = () => {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };

    try {
      await this.adapter.resolveTools();
      const preflight = await this.adapter.preflight();

      if (!preflight.complete) {
        throw new AutoApplyError(
          AutoApplyErrorCode.PROFILE_INCOMPLETE,
          `Simplify Autopilot profile incomplete. Missing: ${preflight.missingFields.join(', ') || 'unknown'}`,
          { missingFields: preflight.missingFields }
        );
      }

      if (preflight.credits.available <= 0) {
        throw new AutoApplyError(
          AutoApplyErrorCode.NO_CREDITS,
          'No Autopilot credits available',
          { credits: preflight.credits }
        );
      }

      if (!preflight.resumeId) {
        limitations.push(
          'No default resume found via list_resumes; submitting with posting defaults.'
        );
      }

      const target = Math.min(jobsNum, preflight.credits.available);
      const counters: RunCounters = {
        submitted: 0,
        skipped: 0,
        failed: 0,
        attempted: 0,
        consecutiveSkips: 0,
        creditsRemainingEstimate: preflight.credits.available,
      };
      const seenPostingIds = new Set<string>();

      const buildResult = (reason: AutoApplyStoppedReason): AutoApplyResult => ({
        jobsNum,
        target,
        submitted: counters.submitted,
        skipped: counters.skipped,
        failed: counters.failed,
        attempted: counters.attempted,
        creditsAvailableAtStart: preflight.credits.available,
        creditsRemainingEstimate: counters.creditsRemainingEstimate,
        limitations,
        stoppedReason: reason,
      });

      const processCandidate = async (
        candidate: AutoApplyMatchCandidate,
        opts: { requireTitleMatch: boolean }
      ): Promise<CandidateOutcome> => {
        if (counters.submitted >= target) {
          return { kind: 'stop', reason: 'target_reached' };
        }
        if (signal?.aborted) {
          return { kind: 'stop', reason: resolveAbortReason(userSignal, timedOut) };
        }
        if (counters.attempted >= maxAttempts) {
          limitations.push(`Reached maxAttempts (${maxAttempts})`);
          return { kind: 'stop', reason: 'safety_limit' };
        }
        if (counters.consecutiveSkips >= maxConsecutiveSkips) {
          limitations.push(`Reached maxConsecutiveSkips (${maxConsecutiveSkips})`);
          return { kind: 'stop', reason: 'safety_limit' };
        }

        if (seenPostingIds.has(candidate.postingId)) {
          counters.skipped += 1;
          counters.consecutiveSkips += 1;
          options.onEvent?.({
            type: 'skip',
            candidate,
            reason: 'duplicate_posting',
          });
          return { kind: 'continue' };
        }
        seenPostingIds.add(candidate.postingId);

        if (opts.requireTitleMatch) {
          if (titleHasExcludedLevel(candidate.title)) {
            counters.skipped += 1;
            counters.consecutiveSkips += 1;
            options.onEvent?.({
              type: 'skip',
              candidate,
              reason: 'title_level_excluded',
            });
            return { kind: 'continue' };
          }
          if (!titleMatchesTargetRole(candidate.title)) {
            counters.skipped += 1;
            counters.consecutiveSkips += 1;
            options.onEvent?.({
              type: 'skip',
              candidate,
              reason: 'title_not_relevant',
            });
            return { kind: 'continue' };
          }
        }

        if (!candidate.autoApplyEnabled) {
          counters.skipped += 1;
          counters.consecutiveSkips += 1;
          options.onEvent?.({
            type: 'skip',
            candidate,
            reason: 'auto_apply_disabled',
          });
          return { kind: 'continue' };
        }

        await this.adapter.pace(paceArgs(options, signal));

        const tracker = await this.adapter.getTrackerStatus(candidate.postingId);
        if (tracker === 'APPLIED') {
          counters.skipped += 1;
          counters.consecutiveSkips += 1;
          options.onEvent?.({
            type: 'skip',
            candidate,
            reason: 'tracker_applied',
          });
          return { kind: 'continue' };
        }

        const { job } = await this.repository.upsertDiscoveredJob({
          source: JobSource.SIMPLIFY,
          externalId: candidate.postingId,
          title: candidate.title,
          company: candidate.company,
          ...(candidate.location ? { location: candidate.location } : {}),
          ...(candidate.url ? { sourceUrl: candidate.url } : {}),
          ...(candidate.salaryMin !== undefined
            ? { salaryMin: candidate.salaryMin }
            : {}),
          ...(candidate.salaryMax !== undefined
            ? { salaryMax: candidate.salaryMax }
            : {}),
          ...(candidate.salaryCurrency
            ? { salaryCurrency: candidate.salaryCurrency }
            : {}),
        });

        if (
          job.status === JobStatus.SUBMITTED ||
          job.status === JobStatus.IN_PROGRESS
        ) {
          counters.skipped += 1;
          counters.consecutiveSkips += 1;
          options.onEvent?.({
            type: 'skip',
            candidate,
            reason: `local_status_${job.status}`,
          });
          return { kind: 'continue' };
        }

        counters.attempted += 1;
        await this.repository.updateStatus(job.id, JobStatus.IN_PROGRESS);

        try {
          await this.adapter.pace(paceArgs(options, signal));

          let result = await this.adapter.submit(candidate.postingId, {
            resumeId: preflight.resumeId,
            settings: preflight.settings,
          });

          if (result.pendingActionToken) {
            result = await this.adapter.confirmPending(
              result.submissionId,
              result.pendingActionToken
            );
          }

          const looksFailed =
            Boolean(result.failureReason) ||
            /fail|error|cancel|abort|refus/i.test(result.status);

          if (looksFailed) {
            counters.failed += 1;
            counters.consecutiveSkips += 1;
            await this.repository.updateStatus(job.id, JobStatus.ABORTED);
            const reason = result.failureReason ?? result.status;
            options.onEvent?.({
              type: 'fail',
              candidate,
              reason,
            });
            if (looksLikeCreditsExhausted(reason)) {
              limitations.push(`Stopped after credit-related failure: ${reason}`);
              return { kind: 'stop', reason: 'credits_exhausted' };
            }
            return { kind: 'continue' };
          }

          if (result.applicationUrl) {
            await this.repository.upsertDiscoveredJob({
              source: JobSource.SIMPLIFY,
              externalId: candidate.postingId,
              title: candidate.title,
              company: candidate.company,
              applicationUrl: result.applicationUrl,
              ...(candidate.url ? { sourceUrl: candidate.url } : {}),
            });
          }

          await this.repository.updateStatus(job.id, JobStatus.SUBMITTED);
          counters.submitted += 1;
          counters.consecutiveSkips = 0;
          counters.creditsRemainingEstimate = Math.max(
            0,
            preflight.credits.available - counters.submitted
          );
          options.onEvent?.({
            type: 'submit',
            candidate,
            status: result.status,
            ...(result.applicationUrl
              ? { applicationUrl: result.applicationUrl }
              : {}),
          });

          if (counters.submitted % 5 === 0) {
            try {
              const credits = await this.adapter.getCredits();
              counters.creditsRemainingEstimate = credits.available;
              if (credits.available <= 0) {
                limitations.push('Autopilot credits reached 0 mid-run');
                return { kind: 'stop', reason: 'credits_exhausted' };
              }
            } catch {
              // Non-fatal; keep estimate from start counts.
            }
          }

          if (counters.submitted >= target) {
            return { kind: 'stop', reason: 'target_reached' };
          }
          return { kind: 'continue' };
        } catch (error) {
          if (isAbortLike(error) || signal?.aborted) {
            return { kind: 'stop', reason: resolveAbortReason(userSignal, timedOut) };
          }
          counters.failed += 1;
          counters.consecutiveSkips += 1;
          const message = error instanceof Error ? error.message : String(error);
          await this.repository.updateStatus(job.id, JobStatus.ABORTED);
          options.onEvent?.({
            type: 'fail',
            candidate,
            reason: message,
          });
          if (looksLikeCreditsExhausted(message)) {
            limitations.push(`Stopped after credit-related failure: ${message}`);
            return { kind: 'stop', reason: 'credits_exhausted' };
          }
          return { kind: 'continue' };
        }
      };

      try {
        // --- Phase 1: personalized matches ---
        let matchPagesFetched = 0;
        let cursor: string | undefined;
        const seenCursors = new Set<string>();
        let matchesExhausted = false;

        while (counters.submitted < target && !matchesExhausted) {
          if (signal?.aborted) {
            return buildResult(resolveAbortReason(userSignal, timedOut));
          }

          await this.adapter.pace(paceArgs(options, signal));

          if (matchPagesFetched >= maxMatchPages) {
            limitations.push(`Reached maxMatchPages (${maxMatchPages})`);
            return buildResult('safety_limit');
          }

          const page = await this.adapter.listMatchCandidates({
            ...(cursor ? { cursor } : {}),
            limit: 25,
            ...(signal ? { signal } : {}),
          });
          matchPagesFetched += 1;

          if (page.items.length === 0) {
            matchesExhausted = true;
            break;
          }

          for (const candidate of page.items) {
            const outcome = await processCandidate(candidate, {
              requireTitleMatch: true,
            });
            if (outcome.kind === 'stop') {
              return buildResult(outcome.reason);
            }
          }

          if (counters.submitted >= target) {
            return buildResult('target_reached');
          }

          if (!page.nextCursor) {
            matchesExhausted = true;
            break;
          }
          if (seenCursors.has(page.nextCursor)) {
            limitations.push('Repeated matches cursor; stopping to avoid loop');
            return buildResult('pagination_loop');
          }
          seenCursors.add(page.nextCursor);
          cursor = page.nextCursor;
        }

        if (counters.submitted >= target) {
          return buildResult('target_reached');
        }

        // --- Phase 2: search_jobs fallback ---
        if (!criteria.includeKeywordSearch) {
          limitations.push('Keyword search fallback disabled (includeKeywordSearch=false)');
          return buildResult('feed_exhausted');
        }

        if (typeof this.adapter.listSearchCandidates !== 'function') {
          limitations.push('search_jobs unavailable; matches feed exhausted');
          return buildResult('feed_exhausted');
        }

        limitations.push('Switched to search_jobs fallback');

        const workArrangements = mapWorkArrangements(criteria);
        const includeLocations = criteria.workplaceTypes.includes('HYBRID');
        const keywords =
          criteria.keywords.length > 0 ? criteria.keywords : ['Frontend Engineer'];

        let searchPagesFetched = 0;
        const listSearch = this.adapter.listSearchCandidates.bind(this.adapter);

        for (const keyword of keywords) {
          if (counters.submitted >= target) {
            return buildResult('target_reached');
          }

          let offset = 0;
          let appliedJobsRevision: string | null | undefined;
          let keywordDone = false;

          while (!keywordDone && counters.submitted < target) {
            if (signal?.aborted) {
              return buildResult(resolveAbortReason(userSignal, timedOut));
            }

            if (searchPagesFetched >= maxSearchPages) {
              limitations.push(`Reached maxSearchPages (${maxSearchPages})`);
              return buildResult('safety_limit');
            }

            await this.adapter.pace(paceArgs(options, signal));

            const page = await listSearch({
              query: keyword,
              countries: ['US'],
              ...(includeLocations && criteria.location
                ? { locations: [criteria.location] }
                : {}),
              ...(workArrangements.length > 0
                ? { workArrangements }
                : {}),
              excludeApplied: criteria.excludePreviouslyApplied,
              ...(appliedJobsRevision
                ? { appliedJobsRevision }
                : {}),
              offset,
              limit: 25,
              sort: 'NEWEST',
              ...(signal ? { signal } : {}),
            });
            searchPagesFetched += 1;

            if (page.appliedJobsRevision) {
              appliedJobsRevision = page.appliedJobsRevision;
            }

            for (const candidate of page.items) {
              const outcome = await processCandidate(candidate, {
                requireTitleMatch: true,
              });
              if (outcome.kind === 'stop') {
                return buildResult(outcome.reason);
              }
            }

            if (
              page.nextOffset === null ||
              page.nextOffset === undefined ||
              page.items.length === 0
            ) {
              keywordDone = true;
            } else {
              offset = page.nextOffset;
            }
          }
        }

        return buildResult(
          counters.submitted >= target ? 'target_reached' : 'feed_exhausted'
        );
      } catch (error) {
        if (isAbortLike(error) || signal?.aborted) {
          return buildResult(resolveAbortReason(userSignal, timedOut));
        }
        throw error;
      }
    } finally {
      clearDeadline();
    }
  }
}
