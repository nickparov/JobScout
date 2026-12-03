import type { WorkplaceType } from '../../../../platform/job-kernel/domain/entities/Job.js';
import type { LocationScope } from './LocationScope.js';

export interface JobSearchCriteria {
  keywords: string[];
  location: string;

  workplaceTypes: WorkplaceType[];

  /**
   * Geography preset for location filters + search guidance.
   * Ops/CLI may override per run; drives hybrid/remote acceptance rules.
   */
  locationScope: LocationScope;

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
