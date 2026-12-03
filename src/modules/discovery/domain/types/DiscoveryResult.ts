export type DiscoveryRunStatus =
  | 'COMPLETED'
  | 'COMPLETED_TARGET_MET'
  | 'CAPPED'
  | 'CANCELLED'
  | 'PARTIAL_FAILURE'
  | 'FAILED';

export interface DiscoverySourceStats {
  retrieved: number;
  duplicates: number;
  eligible: number;
  inserted: number;
  rediscovered: number;
  errors: string[];
}

export interface DiscoveryResult {
  recordsRetrieved: number;
  duplicates: number;
  filteredOut: number;
  previouslyApplied: number;
  uniqueEligible: number;
  inserted: number;
  rediscovered: number;
  withApplicationUrl: number;
  withoutApplicationUrl: number;
  needsReview: number;
  runStatus: DiscoveryRunStatus;
  limitations: string[];
  errors: string[];
  bySource: Record<string, DiscoverySourceStats>;
}
