import { describe, expect, it } from 'vitest';
import { AbortedError } from '../../../src/platform/util/AbortedError.js';
import { Semaphore } from '../../../src/platform/util/semaphore.js';

describe('Semaphore', () => {
  it('limits concurrent holders', async () => {
    const sem = new Semaphore(1);
    const release1 = await sem.acquire();
    let secondAcquired = false;
    const pending = sem.acquire().then((release) => {
      secondAcquired = true;
      release();
    });
    await Promise.resolve();
    expect(secondAcquired).toBe(false);
    release1();
    await pending;
    expect(secondAcquired).toBe(true);
  });

  it('rejects waiters when AbortSignal aborts', async () => {
    const sem = new Semaphore(1);
    const hold = await sem.acquire();
    const ac = new AbortController();
    const waiting = sem.acquire(ac.signal);
    ac.abort();
    await expect(waiting).rejects.toBeInstanceOf(AbortedError);
    hold();
  });

  it('throws immediately when signal already aborted', async () => {
    const sem = new Semaphore(2);
    const ac = new AbortController();
    ac.abort();
    await expect(sem.acquire(ac.signal)).rejects.toBeInstanceOf(AbortedError);
  });
});
