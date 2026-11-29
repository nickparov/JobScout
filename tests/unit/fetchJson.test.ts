import { afterEach, describe, expect, it, vi } from 'vitest';
import { DiscoveryErrorCode } from '../../src/domain/enums/DiscoveryErrorCode.js';
import { DiscoveryError } from '../../src/domain/errors/DiscoveryError.js';
import { fetchJson } from '../../src/infrastructure/http/fetchJson.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('fetchJson error taxonomy', () => {
  it('maps local timeout to REQUEST_TIMEOUT', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      })
    );

    const pending = fetchJson('https://example.com/jobs', {
      timeoutMs: 50,
      retries: 0,
    });
    const assertion = expect(pending).rejects.toMatchObject({
      code: DiscoveryErrorCode.REQUEST_TIMEOUT,
    });
    await vi.advanceTimersByTimeAsync(60);
    await assertion;
  });

  it('maps caller abort to CANCELLED', async () => {
    const ac = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      })
    );

    const pending = fetchJson('https://example.com/jobs', {
      signal: ac.signal,
      timeoutMs: 30_000,
      retries: 0,
    });
    ac.abort();
    await expect(pending).rejects.toBeInstanceOf(DiscoveryError);
    await expect(pending).rejects.toMatchObject({
      code: DiscoveryErrorCode.CANCELLED,
    });
  });

  it('returns JSON on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ jobs: [] }),
      })
    );
    await expect(fetchJson('https://example.com/jobs', { retries: 0 })).resolves.toEqual({
      jobs: [],
    });
  });
});
