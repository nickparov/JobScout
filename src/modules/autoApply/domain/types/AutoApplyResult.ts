export type AutoApplyStoppedReason =
  | 'target_reached'
  | 'feed_exhausted'
  | 'credits_exhausted'
  | 'cancelled'
  | 'run_timeout'
  | 'pagination_loop'
  | 'safety_limit';

export interface AutoApplyResult {
  jobsNum: number;
  target: number;
  submitted: number;
  skipped: number;
  failed: number;
  attempted: number;
  creditsAvailableAtStart: number;
  creditsRemainingEstimate: number;
  limitations: string[];
  stoppedReason: AutoApplyStoppedReason;
}

/** Exit codes for jobs:auto-apply after a completed run (non-throwing). */
export function exitCodeForStoppedReason(reason: AutoApplyStoppedReason): number {
  switch (reason) {
    case 'cancelled':
    case 'run_timeout':
      return 130;
    case 'target_reached':
    case 'feed_exhausted':
    case 'credits_exhausted':
    case 'pagination_loop':
    case 'safety_limit':
      return 0;
    default: {
      const _exhaustive: never = reason;
      return _exhaustive;
    }
  }
}
