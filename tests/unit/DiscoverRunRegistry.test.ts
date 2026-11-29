import { describe, expect, it } from 'vitest';
import { DiscoverRunRegistry } from '../../src/infrastructure/runs/DiscoverRunRegistry.js';

describe('DiscoverRunRegistry', () => {
  it('allows one active run and completes with counters', () => {
    const registry = new DiscoverRunRegistry();
    const run = registry.start();
    expect(run.status).toBe('running');
    expect(() => registry.start()).toThrow(/already in progress/);

    registry.bumpInserted(run.id);
    registry.complete(run.id, {
      inserted: 1,
      rediscovered: 0,
      filteredOut: 2,
      duplicates: 0,
      runStatus: 'COMPLETED_TARGET_MET',
    });

    const done = registry.get(run.id)!;
    expect(done.status).toBe('completed');
    expect(done.counters.inserted).toBe(1);
    expect(registry.hasActive()).toBe(false);
  });
});
