import type { DiscoveredJob } from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import { AbortedError } from '../../../../platform/util/AbortedError.js';
import { Semaphore } from '../../../../platform/util/semaphore.js';
import { DiscoveryErrorCode } from '../../domain/enums/DiscoveryErrorCode.js';
import { DiscoveryError } from '../../domain/errors/DiscoveryError.js';
import type {
  DiscoveryResult,
  DiscoveryRunStatus,
  DiscoverySourceStats,
} from '../../domain/types/DiscoveryResult.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';
import { reportDiscoveryProgress } from '../../infrastructure/utils/discoveryProgress.js';
import type { IJobDiscoveryAdapter } from '../ports/IJobDiscoveryAdapter.js';
import { JobDeduplicationService } from '../../../../platform/job-kernel/application/services/JobDeduplicationService.js';
import { JobFilteringService } from './JobFilteringService.js';

const HEARTBEAT_EVERY = 50;

export type AdapterStopReason =
  | 'exhausted'
  | 'soft_ceiling'
  | 'zero_insert_cap'
  | 'target'
  | 'cancelled'
  | 'error'
  | 'persist_failed';

export interface DiscoverOptions {
  criteria: JobSearchCriteria;
  source?: JobSource;
  signal?: AbortSignal;
  persist?: boolean;
  adapterConcurrency?: number;
  /** Fired only for newly inserted jobs; `id` is the persisted job id. */
  onJob?: (
    job: DiscoveredJob & { id: string; status: JobStatus; filterReason: string }
  ) => void;
  /** Absolute live counters for Ops polling (not only on run complete). */
  onCounters?: (counters: {
    inserted: number;
    rediscovered: number;
    filteredOut: number;
    duplicates: number;
  }) => void;
  onProgress?: (line: string) => void;
}

type DrainMode = 'fair' | 'deepen';

type AdapterSession = {
  adapter: IJobDiscoveryAdapter;
  iterator: AsyncIterator<DiscoveredJob>;
  stopReason: AdapterStopReason | undefined;
};

function assignStatus(job: DiscoveredJob, decision: 'ACCEPT' | 'NEEDS_REVIEW'): JobStatus {
  if (decision === 'NEEDS_REVIEW') return JobStatus.NEEDS_REVIEW;
  if (job.applicationUrl) return JobStatus.PENDING;
  return JobStatus.DISCOVERED;
}

function emptySourceStats(): DiscoverySourceStats {
  return {
    retrieved: 0,
    duplicates: 0,
    eligible: 0,
    inserted: 0,
    rediscovered: 0,
    errors: [],
  };
}

function canUpgradeToNeedsReview(status: JobStatus): boolean {
  return status === JobStatus.DISCOVERED || status === JobStatus.PENDING;
}

export class JobDiscoveryService {
  constructor(
    private readonly adapters: IJobDiscoveryAdapter[],
    private readonly jobRepository: IJobRepository,
    private readonly filteringService: JobFilteringService,
    private readonly deduplicationService: JobDeduplicationService
  ) {}

  async discover(options: DiscoverOptions): Promise<DiscoveryResult> {
    const progress = (line: string) => {
      reportDiscoveryProgress(line);
      options.onProgress?.(line);
    };

    const selected = options.source
      ? this.adapters.filter((a) => a.source === options.source)
      : [...this.adapters];

    if (selected.length === 0) {
      throw new DiscoveryError(
        DiscoveryErrorCode.TOOL_NOT_AVAILABLE,
        options.source
          ? `No discovery adapter registered for source ${options.source}`
          : 'No discovery adapters registered'
      );
    }

    this.deduplicationService.reset();

    const criteria = options.criteria;
    const maxResults = criteria.maxResults ?? 500;
    const softCeiling = Math.max(1, Math.ceil(maxResults / selected.length));
    const retrieveCapWithoutInsert = Math.max(100, softCeiling * 40);
    const concurrency = options.adapterConcurrency ?? 3;

    const result: DiscoveryResult = {
      recordsRetrieved: 0,
      duplicates: 0,
      filteredOut: 0,
      previouslyApplied: 0,
      uniqueEligible: 0,
      inserted: 0,
      rediscovered: 0,
      withApplicationUrl: 0,
      withoutApplicationUrl: 0,
      needsReview: 0,
      runStatus: 'COMPLETED',
      limitations: [],
      errors: [],
      bySource: {},
    };

    for (const adapter of selected) {
      result.bySource[adapter.source] = emptySourceStats();
    }

    const state = {
      /** Claimed insert slots (in-flight + confirmed); caps concurrent overshoot. */
      inserted: 0,
      targetMet: false,
      cancelled: false,
      eligibleBySource: new Map<string, number>(),
    };

    // Synchronous claim/release — must run before any await so parallel adapters
    // cannot both pass a "still under max" check and then both persist.
    const tryClaimInsertSlot = (
      source: JobSource,
      fairShare: boolean
    ): 'ok' | 'target' | 'soft_ceiling' => {
      if (state.targetMet || state.inserted >= maxResults) {
        state.targetMet = true;
        return 'target';
      }
      if (fairShare) {
        const contributed = state.eligibleBySource.get(source) ?? 0;
        if (contributed >= softCeiling) {
          return 'soft_ceiling';
        }
      }
      state.inserted += 1;
      state.eligibleBySource.set(
        source,
        (state.eligibleBySource.get(source) ?? 0) + 1
      );
      if (state.inserted >= maxResults) {
        state.targetMet = true;
      }
      return 'ok';
    };

    const releaseInsertSlot = (source: JobSource): void => {
      state.inserted = Math.max(0, state.inserted - 1);
      const contributed = state.eligibleBySource.get(source) ?? 0;
      if (contributed > 0) {
        state.eligibleBySource.set(source, contributed - 1);
      }
      if (state.inserted < maxResults) {
        state.targetMet = false;
      }
    };

    // One discover() per adapter for the whole run — deepen continues these iterators.
    const sessions = new Map<JobSource, AdapterSession>();
    for (const adapter of selected) {
      const iterable = adapter.discover(criteria, options.signal);
      sessions.set(adapter.source, {
        adapter,
        iterator: iterable[Symbol.asyncIterator](),
        stopReason: undefined,
      });
    }

    progress(
      `Discover start adapters=${selected.length} concurrency=${concurrency} softCeiling=${softCeiling} maxNew=${maxResults}`
    );

    const publishCounters = (force = false) => {
      if (!options.onCounters) return;
      if (!force && result.recordsRetrieved % HEARTBEAT_EVERY !== 0) return;
      options.onCounters({
        inserted: result.inserted,
        rediscovered: result.rediscovered,
        filteredOut: result.filteredOut,
        duplicates: result.duplicates,
      });
    };

    const drainSession = async (
      session: AdapterSession,
      mode: DrainMode
    ): Promise<void> => {
      const { adapter } = session;
      const stats = result.bySource[adapter.source]!;
      let filteredLocal = 0;
      const retrievedAtStart = stats.retrieved;
      const duplicatesAtStart = stats.duplicates;
      const insertedAtStart = stats.inserted;
      const rediscoveredAtStart = stats.rediscovered;
      const fairShare = mode === 'fair';

      try {
        while (true) {
          if (options.signal?.aborted || state.cancelled) {
            state.cancelled = true;
            session.stopReason = 'cancelled';
            progress(`Cancel observed adapter=${adapter.source}`);
            break;
          }
          if (state.targetMet) {
            session.stopReason = 'target';
            break;
          }

          if (fairShare) {
            const contributed = state.eligibleBySource.get(adapter.source) ?? 0;
            if (contributed >= softCeiling) {
              session.stopReason = 'soft_ceiling';
              progress(
                `Adapter ${adapter.source} soft-stop: softCeiling=${softCeiling} inserts=${contributed}`
              );
              break;
            }
            if (contributed === 0 && stats.retrieved >= retrieveCapWithoutInsert) {
              session.stopReason = 'zero_insert_cap';
              progress(
                `Adapter ${adapter.source} soft-stop: retrieved=${stats.retrieved} with 0 inserts (cap=${retrieveCapWithoutInsert})`
              );
              break;
            }
          }

          let next: IteratorResult<DiscoveredJob>;
          try {
            next = await session.iterator.next();
          } catch (error) {
            if (
              options.signal?.aborted ||
              error instanceof AbortedError ||
              (error instanceof DiscoveryError && error.code === DiscoveryErrorCode.CANCELLED)
            ) {
              state.cancelled = true;
              session.stopReason = 'cancelled';
              progress(`Cancel observed adapter=${adapter.source}`);
              return;
            }
            const message =
              error instanceof DiscoveryError
                ? `${error.code}: ${error.message}`
                : error instanceof Error
                  ? error.message
                  : String(error);
            stats.errors.push(message);
            result.errors.push(`[${adapter.source}] ${message}`);
            session.stopReason = 'error';
            return;
          }

          if (next.done) {
            session.stopReason = 'exhausted';
            break;
          }

          const job = next.value;
          stats.retrieved += 1;
          result.recordsRetrieved += 1;

          if (this.deduplicationService.isDuplicate(job)) {
            stats.duplicates += 1;
            result.duplicates += 1;
            publishCounters();
            if (result.recordsRetrieved % HEARTBEAT_EVERY === 0) {
              progress(
                `Heartbeat retrieved=${result.recordsRetrieved} inserted=${result.inserted} filtered=${result.filteredOut} duplicates=${result.duplicates}`
              );
            }
            continue;
          }

          const outcome = this.filteringService.evaluate(job, criteria);
          if (outcome.decision === 'REJECT') {
            filteredLocal += 1;
            result.filteredOut += 1;
            if (outcome.reason === 'previously_applied') {
              result.previouslyApplied += 1;
            }
            publishCounters();
            if (result.recordsRetrieved % HEARTBEAT_EVERY === 0) {
              progress(
                `Heartbeat retrieved=${result.recordsRetrieved} inserted=${result.inserted} filtered=${result.filteredOut} duplicates=${result.duplicates}`
              );
            }
            continue;
          }

          const status = assignStatus(job, outcome.decision);

          // Claim the insert slot synchronously before any await so concurrent
          // adapters cannot overshoot maxResults (or the fair softCeiling).
          const claim = tryClaimInsertSlot(adapter.source, fairShare);
          if (claim === 'soft_ceiling') {
            session.stopReason = 'soft_ceiling';
            progress(
              `Adapter ${adapter.source} soft-stop: softCeiling=${softCeiling} inserts=${state.eligibleBySource.get(adapter.source) ?? 0}`
            );
            break;
          }
          if (claim === 'target') {
            session.stopReason = 'target';
            break;
          }

          let inserted = true;
          let persistedStatus = status;
          let persistedJobId: string | undefined;
          if (options.persist !== false) {
            try {
              const saved = await this.jobRepository.upsertDiscoveredJob(job);
              inserted = saved.inserted;
              persistedJobId = saved.job.id;

              if (outcome.decision === 'NEEDS_REVIEW') {
                if (inserted || canUpgradeToNeedsReview(saved.job.status)) {
                  await this.jobRepository.updateStatus(saved.job.id, JobStatus.NEEDS_REVIEW);
                  persistedStatus = JobStatus.NEEDS_REVIEW;
                } else {
                  persistedStatus = saved.job.status;
                }
              } else {
                persistedStatus = saved.job.status;
              }
            } catch (error) {
              releaseInsertSlot(adapter.source);
              const message =
                error instanceof Error ? error.message : String(error);
              stats.errors.push(`persist failed: ${message}`);
              result.errors.push(`[${adapter.source}] persist failed: ${message}`);
              session.stopReason = 'persist_failed';
              break;
            }
          } else {
            persistedJobId = `dry:${job.source}:${job.externalId ?? job.applicationUrl ?? job.title}`;
          }

          if (!inserted) {
            releaseInsertSlot(adapter.source);
            stats.rediscovered += 1;
            result.rediscovered += 1;
            publishCounters(true);
            continue;
          }

          if (persistedJobId) {
            options.onJob?.({
              ...job,
              id: persistedJobId,
              status: persistedStatus,
              filterReason: outcome.reason,
            });
          }

          // state.inserted / eligibleBySource already claimed; confirm into result.
          stats.inserted += 1;
          stats.eligible += 1;
          result.inserted += 1;
          result.uniqueEligible += 1;
          publishCounters(true);

          if (outcome.decision === 'NEEDS_REVIEW') {
            result.needsReview += 1;
          }
          if (job.applicationUrl) {
            result.withApplicationUrl += 1;
          } else {
            result.withoutApplicationUrl += 1;
          }

          if (result.inserted >= maxResults || state.targetMet) {
            state.targetMet = true;
            session.stopReason = 'target';
            progress(`Target met inserted=${result.inserted}/${maxResults}`);
            break;
          }

          if (result.recordsRetrieved % HEARTBEAT_EVERY === 0) {
            progress(
              `Heartbeat retrieved=${result.recordsRetrieved} inserted=${result.inserted} filtered=${result.filteredOut} duplicates=${result.duplicates}`
            );
          }
        }
      } finally {
        const passRetrieved = stats.retrieved - retrievedAtStart;
        const passDuplicates = stats.duplicates - duplicatesAtStart;
        const passInserted = stats.inserted - insertedAtStart;
        const passRediscovered = stats.rediscovered - rediscoveredAtStart;
        const reason = session.stopReason ?? 'exhausted';
        progress(
          `Adapter ${adapter.source} ${mode} done reason=${reason} retrieved=${passRetrieved} duplicates=${passDuplicates} filtered=${filteredLocal} inserted=${passInserted} rediscovered=${passRediscovered}`
        );
      }
    };

    const semaphore = new Semaphore(concurrency);

    const runWithSemaphore = async (
      session: AdapterSession,
      mode: DrainMode
    ): Promise<void> => {
      const source = session.adapter.source;
      progress(`Semaphore wait adapter=${source} mode=${mode}`);
      let release: (() => void) | undefined;
      try {
        release = await semaphore.acquire(options.signal);
      } catch (error) {
        if (error instanceof AbortedError || options.signal?.aborted) {
          state.cancelled = true;
          session.stopReason = 'cancelled';
          progress(`Semaphore acquire cancelled adapter=${source}`);
          return;
        }
        throw error;
      }
      progress(`Semaphore acquired adapter=${source} mode=${mode}`);
      try {
        await drainSession(session, mode);
      } finally {
        release();
        progress(`Semaphore released adapter=${source}`);
      }
    };

    // Wave 1 — fair-share
    await Promise.all(
      [...sessions.values()].map((session) => runWithSemaphore(session, 'fair'))
    );

    // Deepen — continue held iterators with caps lifted (no refetch / no second discover())
    if (!state.targetMet && !state.cancelled && result.inserted < maxResults) {
      const toResume = [...sessions.values()].filter(
        (s) =>
          s.stopReason === 'soft_ceiling' || s.stopReason === 'zero_insert_cap'
      );
      if (toResume.length > 0) {
        progress(
          `Deepen continue adapters=${toResume.map((s) => s.adapter.source).join(',')}`
        );
        await Promise.all(toResume.map((session) => runWithSemaphore(session, 'deepen')));
      }
    }

    let runStatus: DiscoveryRunStatus = 'COMPLETED';
    if (state.cancelled) {
      runStatus = 'CANCELLED';
    } else if (state.targetMet) {
      runStatus = 'COMPLETED_TARGET_MET';
    } else if (result.errors.length > 0) {
      runStatus = result.inserted > 0 ? 'PARTIAL_FAILURE' : 'FAILED';
    } else if (criteria.maxResults !== undefined && result.inserted >= criteria.maxResults) {
      runStatus = 'CAPPED';
    }

    result.runStatus = runStatus;
    if (!state.targetMet && result.inserted < maxResults && !state.cancelled) {
      result.limitations.push(
        `Target of ${maxResults} unique new eligible jobs not reached (got ${result.inserted}).`
      );
    }

    progress(
      `Discover finished status=${runStatus} retrieved=${result.recordsRetrieved} inserted=${result.inserted} filtered=${result.filteredOut} duplicates=${result.duplicates}`
    );

    return result;
  }
}
