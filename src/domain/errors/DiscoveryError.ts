import { DiscoveryErrorCode } from '../enums/DiscoveryErrorCode.js';

export class DiscoveryError extends Error {
  readonly code: DiscoveryErrorCode;
  readonly retryable: boolean;

  constructor(
    code: DiscoveryErrorCode,
    message: string,
    options?: { retryable?: boolean; cause?: unknown }
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'DiscoveryError';
    this.code = code;
    this.retryable = options?.retryable ?? false;
  }
}
