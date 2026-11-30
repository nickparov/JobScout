/**
 * Run-scoped state for one agentic discovery execution.
 *
 * Owns:
 * - evidence registry (trusted tool outputs keyed by evidenceRef)
 * - fit-result cache (required before / during registration)
 * - budget counters (web searches, source calls, fit evals, estimated cost)
 * - log lines and stop / finish flags
 *
 * Tools mutate this object; DiscoverJobsWithAgent reads it for the final result.
 * The model never writes here directly — only tool execute() handlers do.
 */
import type { JobFitResult } from '../ports/IJobFitEvaluator.js';
import {
  agentCostRates,
  type AgentDiscoveryConfig,
} from '../../config/agentDiscovery.config.js';

export type AgentStopReason =
  | 'TARGET_REACHED'
  | 'BUDGET_EXHAUSTED'
  | 'SEARCH_EXHAUSTED'
  | 'CANCELLED'
  | 'PARTIAL_FAILURE'
  | 'FAILED'
  | 'RUNNING';

export type EvidenceType =
  | 'web_search'
  | 'page_inspect'
  | 'adapter'
  | 'public_board';

export type EvidenceVerification =
  | 'SEARCH_CANDIDATE'
  | 'VERIFIED'
  | 'UNVERIFIED'
  | 'ACCESS_RESTRICTED';

export interface EvidenceRecord {
  evidenceRef: string;
  type: EvidenceType;
  url: string;
  retrievedAt: string;
  verification: EvidenceVerification;
  title?: string | undefined;
  company?: string | undefined;
  location?: string | undefined;
  workplaceType?: string | undefined;
  description?: string | undefined;
  applicationUrl?: string | undefined;
  sourceUrl?: string | undefined;
  externalId?: string | undefined;
  sponsorshipStatus?: 'SUPPORTED' | 'NOT_SUPPORTED' | 'UNKNOWN' | undefined;
  employmentType?: string | undefined;
  postedAt?: string | undefined;
  sourceId?: string | undefined;
  summary?: string | undefined;
  rawFields?: Record<string, unknown> | undefined;
}

export interface AgentRunCounters {
  pendingInserted: number;
  needsReview: number;
  skipped: number;
  duplicates: number;
  rejected: number;
  webSearches: number;
  sourceCalls: number;
  pageInspections: number;
  fitEvaluations: number;
  estimatedCostUsd: number;
  wouldInsert: number;
  wouldReview: number;
  wouldSkip: number;
}

export class DiscoveryRunContext {
  readonly evidence = new Map<string, EvidenceRecord>();
  readonly fitResults = new Map<string, JobFitResult>();
  readonly log: string[] = [];
  readonly startedAt = Date.now();

  private finishRequested = false;
  private finishReason?: string;
  private webSearchDone = false;
  private sourceSearchDone = false;
  private unproductiveSearches = 0;
  private stopReason: AgentStopReason = 'RUNNING';

  readonly counters: AgentRunCounters = {
    pendingInserted: 0,
    needsReview: 0,
    skipped: 0,
    duplicates: 0,
    rejected: 0,
    webSearches: 0,
    sourceCalls: 0,
    pageInspections: 0,
    fitEvaluations: 0,
    estimatedCostUsd: 0,
    wouldInsert: 0,
    wouldReview: 0,
    wouldSkip: 0,
  };

  constructor(
    readonly config: AgentDiscoveryConfig,
    readonly dryRun: boolean,
    readonly signal: AbortSignal,
    readonly careerProfile: string,
    readonly objective?: string,
    private readonly onLog?: (line: string) => void,
    private readonly onProgress?: (counters: AgentRunCounters) => void
  ) {}

  appendLog(line: string): void {
    const stamped = `[${new Date().toISOString()}] ${line}`;
    this.log.push(stamped);
    this.onLog?.(stamped);
    this.emitProgress();
  }

  private emitProgress(): void {
    this.onProgress?.({ ...this.counters });
  }

  putEvidence(record: EvidenceRecord): void {
    this.evidence.set(record.evidenceRef, record);
  }

  getEvidence(ref: string): EvidenceRecord | undefined {
    return this.evidence.get(ref);
  }

  putFit(result: JobFitResult): void {
    this.fitResults.set(result.evidenceRef, result);
  }

  getFit(ref: string): JobFitResult | undefined {
    return this.fitResults.get(ref);
  }

  reserveWebSearch(): boolean {
    if (this.counters.webSearches >= this.config.maxWebSearchCalls) return false;
    this.counters.webSearches += 1;
    this.webSearchDone = true;
    this.addCost(agentCostRates.webSearchCall);
    return true;
  }

  reserveSourceCall(): boolean {
    if (this.counters.sourceCalls >= this.config.maxSourceCalls) return false;
    this.counters.sourceCalls += 1;
    this.sourceSearchDone = true;
    return true;
  }

  reservePageInspection(): boolean {
    if (this.counters.pageInspections >= this.config.maxPageInspections) {
      return false;
    }
    this.counters.pageInspections += 1;
    return true;
  }

  reserveFitEvaluation(count: number): boolean {
    if (
      this.counters.fitEvaluations + count >
      this.config.maxFitEvaluations
    ) {
      return false;
    }
    this.counters.fitEvaluations += count;
    this.addCost(agentCostRates.fitEvalCall * count);
    return true;
  }

  addTokenUsage(inputTokens?: number, outputTokens?: number): void {
    if (inputTokens) {
      this.addCost((inputTokens / 1000) * agentCostRates.inputTokenPer1k);
    }
    if (outputTokens) {
      this.addCost((outputTokens / 1000) * agentCostRates.outputTokenPer1k);
    }
  }

  addCost(usd: number): void {
    this.counters.estimatedCostUsd = Number(
      (this.counters.estimatedCostUsd + usd).toFixed(4)
    );
    this.emitProgress();
  }

  markUnproductive(): void {
    this.unproductiveSearches += 1;
  }

  requestFinish(reason: string): void {
    this.finishRequested = true;
    this.finishReason = reason;
  }

  isFinishRequested(): boolean {
    return this.finishRequested;
  }

  getFinishReasonText(): string | undefined {
    return this.finishReason;
  }

  actionableCount(): number {
    return this.dryRun
      ? this.counters.wouldInsert
      : this.counters.pendingInserted;
  }

  targetReached(): boolean {
    return this.actionableCount() >= this.config.targetNewActionableJobs;
  }

  budgetExhausted(): boolean {
    if (this.signal.aborted) return true;
    if (Date.now() - this.startedAt >= this.config.maxDurationMs) return true;
    if (this.counters.estimatedCostUsd >= this.config.maxEstimatedCostUsd) {
      return true;
    }
    if (this.unproductiveSearches >= this.config.maxUnproductiveSearches) {
      return true;
    }
    return false;
  }

  shouldStopLoop(): boolean {
    return (
      this.targetReached() ||
      this.budgetExhausted() ||
      this.finishRequested ||
      this.signal.aborted
    );
  }

  setStopReason(reason: AgentStopReason): void {
    this.stopReason = reason;
  }

  resolveStopReason(failed?: boolean): AgentStopReason {
    if (this.signal.aborted) return 'CANCELLED';
    if (failed) return 'FAILED';
    if (this.targetReached()) return 'TARGET_REACHED';
    if (this.budgetExhausted()) return 'BUDGET_EXHAUSTED';
    if (!this.webSearchDone || (this.hasAdaptersHint && !this.sourceSearchDone)) {
      return 'PARTIAL_FAILURE';
    }
    if (this.finishRequested) return 'SEARCH_EXHAUSTED';
    return this.stopReason === 'RUNNING' ? 'SEARCH_EXHAUSTED' : this.stopReason;
  }

  /** Set by use case when adapters are available. */
  hasAdaptersHint = false;

  didWebSearch(): boolean {
    return this.webSearchDone;
  }

  didSourceSearch(): boolean {
    return this.sourceSearchDone;
  }

  progressSnapshot(): Record<string, unknown> {
    return {
      ...this.counters,
      elapsedMs: Date.now() - this.startedAt,
      target: this.config.targetNewActionableJobs,
      remainingTarget: Math.max(
        0,
        this.config.targetNewActionableJobs - this.actionableCount()
      ),
      dryRun: this.dryRun,
      webSearchDone: this.webSearchDone,
      sourceSearchDone: this.sourceSearchDone,
      finishRequested: this.finishRequested,
      finishReason: this.finishReason,
      evidenceCount: this.evidence.size,
      fitCount: this.fitResults.size,
    };
  }
}
