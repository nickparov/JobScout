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
import type { IJobDiscoveryAdapter } from '../ports/IJobDiscoveryAdapter.js';
import { JobDeduplicationService } from './JobDeduplicationService.js';
import { JobFilteringService } from './JobFilteringService.js';

export interface DiscoverOptions {
  criteria: JobSearchCriteria;
  source?: JobSource;
  signal?: AbortSignal;
  persist?: boolean;
  adapterConcurrency?: number;
  onJob?: (job: DiscoveredJob & { status: JobStatus; filterReason: string }) => void;
}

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
      inserted: 0,
      targetMet: false,
      cancelled: false,
      softCeilingEnabled: true,
      eligibleBySource: new Map<string, number>(),
    };

    const runAdapter = async (adapter: IJobDiscoveryAdapter): Promise<void> => {
      const stats = result.bySource[adapter.source]!;
      try {
        for await (const job of adapter.discover(criteria, options.signal)) {
          if (options.signal?.aborted || state.cancelled) {
            state.cancelled = true;
            break;
          }
          if (state.targetMet) break;

          if (state.softCeilingEnabled) {
            const contributed = state.eligibleBySource.get(adapter.source) ?? 0;
            if (contributed >= softCeiling) break;
            // Stop draining zero-insert sources during fair-share pass.
            if (contributed === 0 && stats.retrieved >= retrieveCapWithoutInsert) {
              break;
            }
          }

          stats.retrieved += 1;
          result.recordsRetrieved += 1;

          if (this.deduplicationService.isDuplicate(job)) {
            stats.duplicates += 1;
            result.duplicates += 1;
            continue;
          }

          const outcome = this.filteringService.evaluate(job, criteria);
          if (outcome.decision === 'REJECT') {
            result.filteredOut += 1;
            if (outcome.reason === 'previously_applied') {
              result.previouslyApplied += 1;
            }
            continue;
          }

          const status = assignStatus(job, outcome.decision);

          let inserted = true;
          let persistedStatus = status;
          if (options.persist !== false) {
            try {
              const saved = await this.jobRepository.upsertDiscoveredJob(job);
              inserted = saved.inserted;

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
              const message =
                error instanceof Error ? error.message : String(error);
              stats.errors.push(`persist failed: ${message}`);
              result.errors.push(`[${adapter.source}] persist failed: ${message}`);
              break;
            }
          }

          if (!inserted) {
            stats.rediscovered += 1;
            result.rediscovered += 1;
            continue;
          }

          options.onJob?.({
            ...job,
            status: persistedStatus,
            filterReason: outcome.reason,
          });

          stats.inserted += 1;
          stats.eligible += 1;
          result.inserted += 1;
          result.uniqueEligible += 1;
          state.inserted += 1;
          state.eligibleBySource.set(
            adapter.source,
            (state.eligibleBySource.get(adapter.source) ?? 0) + 1
          );

          if (outcome.decision === 'NEEDS_REVIEW') {
            result.needsReview += 1;
          }
          if (job.applicationUrl) {
            result.withApplicationUrl += 1;
          } else {
            result.withoutApplicationUrl += 1;
          }

          if (result.inserted >= maxResults) {
            state.targetMet = true;
            break;
          }
        }
      } catch (error) {
        if (
          options.signal?.aborted ||
          error instanceof AbortedError ||
          (error instanceof DiscoveryError && error.code === DiscoveryErrorCode.CANCELLED)
        ) {
          state.cancelled = true;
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
      }
    };

    const semaphore = new Semaphore(concurrency);
    await Promise.all(
      selected.map(async (adapter) => {
        const release = await semaphore.acquire();
        try {
          await runAdapter(adapter);
        } finally {
          release();
        }
      })
    );

    // Rebalance: lift soft ceiling if target unmet and adapters may have more.
    if (
      !state.targetMet &&
      !state.cancelled &&
      result.inserted < maxResults &&
      state.softCeilingEnabled
    ) {
      state.softCeilingEnabled = false;
      const toResume = selected.filter((adapter) => {
        const contributed = state.eligibleBySource.get(adapter.source) ?? 0;
        return contributed >= softCeiling;
      });
      if (toResume.length > 0) {
        await Promise.all(
          toResume.map(async (adapter) => {
            const release = await semaphore.acquire();
            try {
              await runAdapter(adapter);
            } finally {
              release();
            }
          })
        );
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

    return result;
  }
}
