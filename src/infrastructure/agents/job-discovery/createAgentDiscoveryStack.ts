/**
 * DI factory for agentic discovery.
 *
 * Construction order:
 * 1. Load editable fit rules from config/agentFitScoring.json
 * 2. Build OpenAI web-search + fit-evaluator providers + page reader
 * 3. Wire those into JobDiscoveryAgent (plus adapters + repository from the root)
 * 4. Wrap the agent in DiscoverJobsWithAgent for CLI/HTTP entry points
 *
 * Called from composition-root.ts and api-composition-root.ts when OPENAI_API_KEY is set.
 */
import type { IJobDiscoveryAdapter } from '../../../application/ports/IJobDiscoveryAdapter.js';
import type { IJobRepository } from '../../../application/ports/IJobRepository.js';
import { DiscoverJobsWithAgent } from '../../../application/use-cases/DiscoverJobsWithAgent.js';
import { loadAgentFitScoring } from '../../../config/loadAgentFitScoring.js';
import { OpenAiWebSearchProvider } from '../../web/OpenAiWebSearchProvider.js';
import { PublicJobPageReader } from '../../web/PublicJobPageReader.js';
import { JobDiscoveryAgent } from './JobDiscoveryAgent.js';
import { OpenAiJobFitEvaluator } from './OpenAiJobFitEvaluator.js';

export function createAgentDiscoveryStack(input: {
  apiKey: string;
  model: string;
  adapters: IJobDiscoveryAdapter[];
  repository: IJobRepository;
  httpTimeoutMs?: number;
}): DiscoverJobsWithAgent {
  const scoring = loadAgentFitScoring();
  const webSearch = new OpenAiWebSearchProvider({
    apiKey: input.apiKey,
    model: input.model,
  });
  const fitEvaluator = new OpenAiJobFitEvaluator({
    apiKey: input.apiKey,
    model: input.model,
    scoring,
  });
  const pageReader = new PublicJobPageReader(input.httpTimeoutMs ?? 15_000);
  const agent = new JobDiscoveryAgent({
    apiKey: input.apiKey,
    model: input.model,
    webSearch,
    pageReader,
    fitEvaluator,
    adapters: input.adapters,
    repository: input.repository,
  });
  return new DiscoverJobsWithAgent(agent);
}
