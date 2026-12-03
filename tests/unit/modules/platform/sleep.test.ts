import { describe, expect, it } from 'vitest';
import { DiscoveryError } from '../../../../src/modules/discovery/domain/errors/DiscoveryError.js';
import { DiscoveryErrorCode } from '../../../../src/modules/discovery/domain/enums/DiscoveryErrorCode.js';
import { sleep, sleepWithJitter } from '../../../../src/platform/util/sleep.js';

describe('sleep utilities', () => {
  it('sleepWithJitter returns a value in range', async () => {
    const waited = await sleepWithJitter(5, 10);
    expect(waited).toBeGreaterThanOrEqual(5);
    expect(waited).toBeLessThanOrEqual(10);
  });

  it('cancels mid-sleep', async () => {
    const ac = new AbortController();
    const pending = sleep(1_000, ac.signal);
    ac.abort();
    await expect(pending).rejects.toMatchObject({
      code: DiscoveryErrorCode.CANCELLED,
    } satisfies Partial<DiscoveryError>);
  });
});
