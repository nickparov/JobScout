/**
 * Shared entry for agentic job discovery (CLI, HTTP, Ops).
 *
 * High-level steps in execute():
 * 1. Merge default budgets with caller overrides.
 * 2. Arm a wall-clock AbortController (also linked to caller cancel/SIGINT).
 * 3. Create a run-scoped DiscoveryRunContext (evidence, fit cache, counters, logs).
 * 4. Delegate the ToolLoopAgent run to IJobDiscoveryAgent.
 * 5. Resolve a deterministic stopReason and return counters + log.
 *
 * Persistence and tool safety live inside the agent tools, not this class.
 */
import type { IJobDiscoveryAgent } from '../ports/IJobDiscoveryAgent.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';
import {
  agentDiscoveryConfig,
  type AgentDiscoveryConfig,
} from '../../config/agentDiscovery.config.js';
import {
  DiscoveryRunContext,
  type AgentStopReason,
} from '../services/DiscoveryRunContext.js';

export interface DiscoverJobsWithAgentInput {
  criteria: JobSearchCriteria;
  careerProfile: string;
  config?: Partial<AgentDiscoveryConfig> | undefined;
  dryRun?: boolean | undefined;
  objective?: string | undefined;
  signal?: AbortSignal | undefined;
  onLog?: ((line: string) => void) | undefined;
  onProgress?: ((counters: DiscoveryRunContext['counters']) => void) | undefined;
  hasAdapters?: boolean | undefined;
}

export interface DiscoverJobsWithAgentResult {
  stopReason: AgentStopReason;
  counters: DiscoveryRunContext['counters'];
  elapsedMs: number;
  steps: number;
  webCoverageIncomplete: boolean;
  log: string[];
}

export class DiscoverJobsWithAgent {
  constructor(private readonly agent: IJobDiscoveryAgent) {}

  async execute(
    input: DiscoverJobsWithAgentInput
  ): Promise<DiscoverJobsWithAgentResult> {
    // Step 1 — effective run budgets
    const config: AgentDiscoveryConfig = {
      ...agentDiscoveryConfig,
      ...input.config,
    };

    // Step 2 — deadline + parent cancellation
    const parentSignal = input.signal;
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), config.maxDurationMs);

    const onParentAbort = () => timeout.abort();
    parentSignal?.addEventListener('abort', onParentAbort, { once: true });

    // Step 3 — run-scoped state for tools
    const ctx = new DiscoveryRunContext(
      config,
      Boolean(input.dryRun),
      timeout.signal,
      input.careerProfile,
      input.objective,
      input.onLog,
      input.onProgress
    );
    input.onProgress?.({ ...ctx.counters });
    ctx.hasAdaptersHint = input.hasAdapters !== false;

    ctx.appendLog(
      `Agent discovery started (target=${config.targetNewActionableJobs}, dryRun=${ctx.dryRun})`
    );

    // Step 4 — autonomous tool loop
    let steps = 0;
    let failed = false;
    try {
      const result = await this.agent.run({
        ctx,
        criteria: {
          ...input.criteria,
          maxResults: config.targetNewActionableJobs,
        },
      });
      steps = result.steps;
    } catch (error) {
      failed = true;
      ctx.appendLog(
        `Agent failed: ${error instanceof Error ? error.message : String(error)}`
      );
      if (!timeout.signal.aborted) {
        throw error;
      }
    } finally {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    }

    // Step 5 — runtime-owned final status
    const stopReason = ctx.resolveStopReason(failed);
    ctx.setStopReason(stopReason);
    ctx.appendLog(
      `Finished (${stopReason}): pending=${ctx.counters.pendingInserted} review=${ctx.counters.needsReview} skipped=${ctx.counters.skipped} cost~$${ctx.counters.estimatedCostUsd}`
    );

    return {
      stopReason,
      counters: { ...ctx.counters },
      elapsedMs: Date.now() - ctx.startedAt,
      steps,
      webCoverageIncomplete: !ctx.didWebSearch(),
      log: [...ctx.log],
    };
  }
}
