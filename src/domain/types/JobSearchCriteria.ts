import type { WorkplaceType } from '../entities/Job.js';

export interface JobSearchCriteria {
  keywords: string[];
  location: string;

  workplaceTypes: WorkplaceType[];

  includeNationwideRemote: boolean;
  includePersonalizedMatches: boolean;
  includeKeywordSearch: boolean;
  excludePreviouslyApplied: boolean;
  excludeExplicitNoSponsorship: boolean;

  maxResults?: number;
  maxPagesPerQuery?: number;

  /** Random delay between MCP discovery calls (ms). */
  mcpMinDelayMs?: number;
  mcpMaxDelayMs?: number;
}
