import { AbortedError } from '../../../../platform/util/AbortedError.js';
import { logger } from '../../../../platform/logging/logger.js';
import { DiscoveryErrorCode } from '../../domain/enums/DiscoveryErrorCode.js';
import { DiscoveryError } from '../../domain/errors/DiscoveryError.js';
import { HttpError } from '../http/discoveryFetch.js';
import { appendDiscoveryProgress } from './discoveryProgress.js';

export function isCancelError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (error instanceof AbortedError) return true;
  return (
    error instanceof DiscoveryError && error.code === DiscoveryErrorCode.CANCELLED
  );
}

/** Soft unit failures that should skip a board/page without killing the adapter. */
export function isSkippableUnitError(error: unknown): boolean {
  if (error instanceof DiscoveryError) {
    return (
      error.code === DiscoveryErrorCode.REQUEST_TIMEOUT ||
      error.code === DiscoveryErrorCode.CONNECTION_FAILED ||
      error.code === DiscoveryErrorCode.RATE_LIMITED ||
      error.code === DiscoveryErrorCode.INVALID_TOOL_RESPONSE
    );
  }
  if (error instanceof HttpError) {
    return error.status === 429 || error.status >= 500 || error.status === 403;
  }
  return true;
}

export function logSkippedUnit(
  source: string,
  unit: string,
  error: unknown
): void {
  const message =
    error instanceof Error ? error.message : String(error);
  logger.warn({ source, unit, err: message }, 'Skipping discovery unit after error');
  appendDiscoveryProgress(`skip ${source} unit=${unit}: ${message}`, 'warn');
}
