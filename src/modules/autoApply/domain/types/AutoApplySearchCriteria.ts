import type { WorkplaceType } from '../../../../platform/job-kernel/domain/entities/Job.js';

/** Fields Autopilot actually reads from config / execute options. */
export interface AutoApplySearchCriteria {
  /** Keyword queries for Phase 2 `search_jobs`. */
  keywords: string[];
  /**
   * Pinned on `search_jobs` only when `workplaceTypes` includes `HYBRID`.
   * Ignored for REMOTE-only Autopilot search.
   */
  location?: string;
  /** Mapped to Simplify `workArrangements` (REMOTE / HYBRID / IN_PERSON). */
  workplaceTypes: WorkplaceType[];
  /** When false, skip Phase 2 after matches are exhausted. */
  includeKeywordSearch: boolean;
  /** Passed to `search_jobs` as `excludeApplied`. */
  excludePreviouslyApplied: boolean;
  mcpMinDelayMs?: number;
  mcpMaxDelayMs?: number;
}
