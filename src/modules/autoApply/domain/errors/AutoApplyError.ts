export enum AutoApplyErrorCode {
  PROFILE_INCOMPLETE = 'PROFILE_INCOMPLETE',
  NO_CREDITS = 'NO_CREDITS',
  NO_RESUME = 'NO_RESUME',
  TOOL_NOT_AVAILABLE = 'TOOL_NOT_AVAILABLE',
  CANCELLED = 'CANCELLED',
  SUBMIT_FAILED = 'SUBMIT_FAILED',
}

export class AutoApplyError extends Error {
  constructor(
    readonly code: AutoApplyErrorCode,
    message: string,
    readonly details?: unknown
  ) {
    super(message);
    this.name = 'AutoApplyError';
  }
}
