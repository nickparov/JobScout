import type { JobSearchCriteria } from '../domain/types/JobSearchCriteria.js';
import { loadEnvironment } from './environment.js';

const env = loadEnvironment();

export const jobSearchConfig: JobSearchCriteria = {
  keywords: [
    'Senior Frontend Engineer',
    'Frontend Engineer',
    'React Developer',
    'Frontend Software Engineer',
    'Full Stack Engineer',
    'Senior React Developer',
    'Software Engineer',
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
