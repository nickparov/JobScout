import type { JobSearchCriteria } from '../domain/types/JobSearchCriteria.js';
import { loadEnvironment } from '../../../platform/config/environment.js';

const env = loadEnvironment();

/** Discover / multi-source search defaults. Autopilot uses `autoApplySearch.config` instead. */
export const jobSearchConfig: JobSearchCriteria = {
  // Search / docs hints — deterministic title gate is Frontend|Fullstack|React|JS/TS
  // engineer/developer (see JobFilteringService.titleMatchesTargetRole).
  keywords: [
    'Senior Full Stack Engineer',
    'Senior Full Stack Software Engineer',
    'Full Stack Engineer',
    'Full Stack Software Engineer',
    'Senior Software Engineer',
    'Senior Frontend Engineer',
    'Frontend Software Engineer',
    'Node.js Engineer',
    'TypeScript Engineer',
    'React Engineer',
    'Lead Full Stack Engineer',
    'Lead Frontend Engineer',
  ],

  location: 'Chicago, IL',

  workplaceTypes: ['REMOTE', 'HYBRID', 'ONSITE'],

  locationScope: 'CHICAGO_METRO',

  includeNationwideRemote: false,
  includePersonalizedMatches: true,
  includeKeywordSearch: true,
  excludePreviouslyApplied: true,
  excludeExplicitNoSponsorship: true,

  maxResults: env.MAX_RESULTS,
  maxPagesPerQuery: 20,
  mcpMinDelayMs: env.MCP_MIN_DELAY_MS,
  mcpMaxDelayMs: env.MCP_MAX_DELAY_MS,
};
