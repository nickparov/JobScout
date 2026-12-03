import { DiscoveryError } from '../../modules/discovery/domain/errors/DiscoveryError.js';
import { DiscoveryErrorCode } from '../../modules/discovery/domain/enums/DiscoveryErrorCode.js';

export function randomIntInclusive(min: number, max: number): number {
  if (max <= min) return min;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  if (signal?.aborted) {
    throw new DiscoveryError(DiscoveryErrorCode.CANCELLED, 'Cancelled during wait');
  }

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new DiscoveryError(DiscoveryErrorCode.CANCELLED, 'Cancelled during wait'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function sleepWithJitter(
  minMs: number,
  maxMs: number,
  signal?: AbortSignal
): Promise<number> {
  const delay = randomIntInclusive(Math.max(0, minMs), Math.max(0, maxMs));
  await sleep(delay, signal);
  return delay;
}
