export enum AutoApplyErrorCode {
  PROFILE_INCOMPLETE = 'PROFILE_INCOMPLETE',
  NO_CREDITS = 'NO_CREDITS',
  NO_RESUME = 'NO_RESUME',
  TOOL_NOT_AVAILABLE = 'TOOL_NOT_AVAILABLE',
  CANCELLED = 'CANCELLED',
  SUBMIT_FAILED = 'SUBMIT_FAILED',
  AUTHENTICATION_REQUIRED = 'AUTHENTICATION_REQUIRED',
  AUTHORIZATION_FAILED = 'AUTHORIZATION_FAILED',
  REQUEST_TIMEOUT = 'REQUEST_TIMEOUT',
  RATE_LIMITED = 'RATE_LIMITED',
  CONNECTION_FAILED = 'CONNECTION_FAILED',
}

export class AutoApplyError extends Error {
  readonly code: AutoApplyErrorCode;
  readonly retryable: boolean;
  readonly details?: unknown;

  constructor(
    code: AutoApplyErrorCode,
    message: string,
    options?: { retryable?: boolean; cause?: unknown; details?: unknown }
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AutoApplyError';
    this.code = code;
    this.retryable = options?.retryable ?? false;
    this.details = options?.details;
  }
}
