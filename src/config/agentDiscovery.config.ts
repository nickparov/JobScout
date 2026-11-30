export interface AgentDiscoveryConfig {
  targetNewActionableJobs: number;
  maxAgentSteps: number;
  maxDurationMs: number;
  maxWebSearchCalls: number;
  maxSourceCalls: number;
  maxPageInspections: number;
  maxFitEvaluations: number;
  maxRegistrationBatchSize: number;
  maxConcurrentReads: number;
  maxUnproductiveSearches: number;
  maxEstimatedCostUsd: number;
}

export const agentDiscoveryConfig: AgentDiscoveryConfig = {
  targetNewActionableJobs: 100, // stop when this many new PENDING jobs are inserted (or WOULD_INSERT in dry-run)
  maxAgentSteps: 75, // hard cap on ToolLoopAgent steps (model tool-call turns)
  maxDurationMs: 10 * 60_000, // wall-clock abort for the whole run (10 min)
  maxWebSearchCalls: 25, // max searchWeb tool calls
  maxSourceCalls: 20, // max searchDiscoverySource adapter runs
  maxPageInspections: 150, // max inspectJobPage fetches
  maxFitEvaluations: 100, // max jobs scored by evaluateJobFit (incl. auto-fit in register)
  maxRegistrationBatchSize: 10, // max jobs per registerDiscoveredJobs call
  maxConcurrentReads: 3, // reserved concurrency for page reads (not wired into tools yet)
  maxUnproductiveSearches: 5, // consecutive empty searchWeb/searchDiscoverySource before budget stop
  maxEstimatedCostUsd: 3, // rough local cost ceiling (tokens + web/fit rate estimates)
};

/** Rough local cost estimate rates (USD) — not provider billing. */
export const agentCostRates = {
  inputTokenPer1k: 0.00015,
  outputTokenPer1k: 0.0006,
  webSearchCall: 0.025,
  fitEvalCall: 0.01,
};
