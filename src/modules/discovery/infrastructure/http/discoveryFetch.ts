import { AbortedError } from '../../../../platform/util/AbortedError.js';
import { sleep } from '../../../../platform/util/sleep.js';
import { DiscoveryErrorCode } from '../../domain/enums/DiscoveryErrorCode.js';
import { DiscoveryError } from '../../domain/errors/DiscoveryError.js';

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly url: string
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export interface DiscoveryFetchOptions {
  signal?: AbortSignal | undefined;
  timeoutMs?: number | undefined;
  headers?: Record<string, string> | undefined;
  retries?: number | undefined;
  retryBackoffMs?: number | undefined;
  method?: 'GET' | 'POST' | undefined;
  body?: string | undefined;
}

const DEFAULT_UA = 'JobScout/1.0 (+local job discovery; respectful crawler)';

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: string }).name;
  return name === 'AbortError' || name === 'TimeoutError';
}

function throwClassifiedAbort(
  error: unknown,
  url: string,
  signal: AbortSignal | undefined,
  timedOut: boolean
): never {
  if (signal?.aborted) {
    throw new DiscoveryError(DiscoveryErrorCode.CANCELLED, `Request cancelled for ${url}`, {
      cause: error,
    });
  }
  if (timedOut || isAbortError(error)) {
    throw new DiscoveryError(
      DiscoveryErrorCode.REQUEST_TIMEOUT,
      `Request timed out for ${url}`,
      { retryable: true, cause: error }
    );
  }
  const message = error instanceof Error ? error.message : String(error);
  throw new DiscoveryError(
    DiscoveryErrorCode.CONNECTION_FAILED,
    `Connection failed for ${url}: ${message}`,
    { retryable: true, cause: error }
  );
}

/** HTTP JSON fetch for discovery adapters (timeouts, retries, DiscoveryError taxonomy). */
export async function fetchDiscoveryJson<T>(
  url: string,
  options: DiscoveryFetchOptions = {}
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const retries = options.retries ?? 3;
  const retryBackoffMs = options.retryBackoffMs ?? 1_000;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (options.signal?.aborted) {
      throw new DiscoveryError(DiscoveryErrorCode.CANCELLED, `Request cancelled for ${url}`);
    }

    const controller = new AbortController();
    let timedOut = false;
    const onAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const method = options.method ?? 'GET';
      const response = await fetch(url, {
        method,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': DEFAULT_UA,
          ...(method === 'POST' && options.body
            ? { 'Content-Type': 'application/json' }
            : {}),
          ...options.headers,
        },
        ...(options.body !== undefined ? { body: options.body } : {}),
      });

      if (response.status === 429 || response.status >= 500) {
        if (attempt < retries) {
          const retryAfter = Number(response.headers.get('retry-after'));
          const delay =
            Number.isFinite(retryAfter) && retryAfter > 0
              ? retryAfter * 1000
              : retryBackoffMs * 2 ** attempt;
          await sleep(delay, options.signal);
          continue;
        }
        throw new HttpError(`HTTP ${response.status} for ${url}`, response.status, url);
      }

      if (!response.ok) {
        throw new HttpError(`HTTP ${response.status} for ${url}`, response.status, url);
      }

      try {
        return (await response.json()) as T;
      } catch (error) {
        const invalid = new DiscoveryError(
          DiscoveryErrorCode.INVALID_TOOL_RESPONSE,
          `Invalid JSON response for ${url}`,
          { retryable: true, cause: error }
        );
        if (attempt < retries) {
          lastError = invalid;
          await sleep(retryBackoffMs * 2 ** attempt, options.signal);
          continue;
        }
        throw invalid;
      }
    } catch (error) {
      lastError = error;

      if (
        error instanceof AbortedError ||
        (error instanceof DiscoveryError && error.code === DiscoveryErrorCode.CANCELLED)
      ) {
        throw error;
      }
      if (error instanceof HttpError && error.status < 500 && error.status !== 429) {
        throw error;
      }

      const abortLike = timedOut || isAbortError(error);
      if (abortLike && options.signal?.aborted) {
        throwClassifiedAbort(error, url, options.signal, timedOut);
      }

      if (attempt < retries && !options.signal?.aborted) {
        await sleep(retryBackoffMs * 2 ** attempt, options.signal);
        continue;
      }

      if (
        error instanceof HttpError ||
        error instanceof DiscoveryError ||
        error instanceof AbortedError
      ) {
        throw error;
      }
      throwClassifiedAbort(error, url, options.signal, timedOut);
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/** HTTP text fetch for discovery (same timeout / DiscoveryError taxonomy). */
export async function fetchDiscoveryText(
  url: string,
  options: DiscoveryFetchOptions = {}
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    if (options.signal?.aborted) {
      throw new DiscoveryError(DiscoveryErrorCode.CANCELLED, `Request cancelled for ${url}`);
    }
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': DEFAULT_UA,
        ...options.headers,
      },
    });
    if (!response.ok) {
      throw new HttpError(`HTTP ${response.status} for ${url}`, response.status, url);
    }
    return await response.text();
  } catch (error) {
    if (
      error instanceof HttpError ||
      error instanceof DiscoveryError ||
      error instanceof AbortedError
    ) {
      throw error;
    }
    throwClassifiedAbort(error, url, options.signal, timedOut);
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }
}
