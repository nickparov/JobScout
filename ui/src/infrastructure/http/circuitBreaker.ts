export type CircuitState = 'closed' | 'open' | 'half-open';

type CircuitBreakerOptions = {
  failureThreshold: number;
  cooldownMs: number;
};

const DEFAULT_OPTIONS: CircuitBreakerOptions = {
  failureThreshold: 5,
  cooldownMs: 30_000,
};

/** Consecutive-failure breaker for one API module (e.g. /api/jobs). */
export class CircuitBreaker {
  private state: CircuitState = 'closed';
  private failures = 0;
  private openedAt: number | null = null;
  private probeInFlight = false;

  constructor(
    readonly key: string,
    private readonly options: CircuitBreakerOptions = DEFAULT_OPTIONS
  ) {}

  assertCanRequest(): void {
    if (this.state === 'closed') return;

    if (this.state === 'open') {
      if (
        this.openedAt !== null &&
        Date.now() < this.openedAt + this.options.cooldownMs
      ) {
        throw new Error(
          `Circuit open for ${this.key}; retry after cooldown`
        );
      }
      this.state = 'half-open';
      this.probeInFlight = true;
      return;
    }

    // half-open: only one probe at a time
    if (this.probeInFlight) {
      throw new Error(
        `Circuit half-open for ${this.key}; probe already in flight`
      );
    }
    this.probeInFlight = true;
  }

  recordSuccess(): void {
    this.state = 'closed';
    this.failures = 0;
    this.openedAt = null;
    this.probeInFlight = false;
  }

  recordFailure(): void {
    this.probeInFlight = false;

    if (this.state === 'half-open') {
      this.state = 'open';
      this.openedAt = Date.now();
      return;
    }

    this.failures += 1;
    if (this.failures >= this.options.failureThreshold) {
      this.state = 'open';
      this.openedAt = Date.now();
    }
  }
}

/** One breaker per /api/{module} path prefix. */
export class CircuitBreakerRegistry {
  private readonly breakers = new Map<string, CircuitBreaker>();

  forPath(urlPath: string): CircuitBreaker {
    const key = moduleKeyFromPath(urlPath);
    let breaker = this.breakers.get(key);
    if (!breaker) {
      breaker = new CircuitBreaker(key);
      this.breakers.set(key, breaker);
    }
    return breaker;
  }
}

/** `/api/imports/url-file?x=1` → `/api/imports` */
export function moduleKeyFromPath(urlPath: string): string {
  const pathname = (urlPath.split('?')[0] ?? urlPath).trim();
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length >= 2) {
    return `/${segments[0]}/${segments[1]}`;
  }
  return pathname.startsWith('/') ? pathname : `/${pathname}`;
}

export const circuitBreakerRegistry = new CircuitBreakerRegistry();
