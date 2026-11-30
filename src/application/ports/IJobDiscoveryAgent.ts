import type { DiscoveryRunContext } from '../services/DiscoveryRunContext.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';

export interface JobDiscoveryAgentRunInput {
  ctx: DiscoveryRunContext;
  criteria: JobSearchCriteria;
}

export interface JobDiscoveryAgentRunResult {
  text?: string;
  steps: number;
}

export interface IJobDiscoveryAgent {
  run(input: JobDiscoveryAgentRunInput): Promise<JobDiscoveryAgentRunResult>;
}
