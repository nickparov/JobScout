import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/infrastructure/persistence/sqlite/database.js';
import { DiscoverRunRegistry } from '../../src/infrastructure/runs/DiscoverRunRegistry.js';

describe('DiscoverRunRegistry', () => {
  it('allows one active run and completes with counters', () => {
    const registry = new DiscoverRunRegistry();
    const run = registry.start();
    expect(run.status).toBe('running');
    expect(run.type).toBe('discover');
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

  it('supports agent runs, cancel, and shared active lock', () => {
    const registry = new DiscoverRunRegistry();
    const run = registry.start('discover-agent', { dryRun: true });
    expect(run.type).toBe('discover-agent');
    expect(run.dryRun).toBe(true);
    expect(registry.getAbortSignal(run.id)?.aborted).toBe(false);

    expect(() => registry.start('discover')).toThrow(/already in progress/);

    const cancelling = registry.requestCancel(run.id)!;
    expect(cancelling.status).toBe('cancelling');
    expect(registry.getAbortSignal(run.id)?.aborted).toBe(true);

    registry.complete(run.id, {
      inserted: 0,
      rediscovered: 0,
      filteredOut: 0,
      duplicates: 0,
      runStatus: 'CANCELLED',
      pendingInserted: 0,
      skipped: 1,
    });
    expect(registry.hasActive()).toBe(false);
  });
});

describe('DiscoverRunRegistry SQLite persistence', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('flushes buffered logs and hydrates get() after memory eviction', () => {
    dir = mkdtempSync(join(tmpdir(), 'jobscout-runs-'));
    let db;
    try {
      db = openDatabase(join(dir, 'test.db'));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // Local Node may lack a matching better-sqlite3 native binary (Docker/Node 20 OK).
      if (
        message.includes('NODE_MODULE_VERSION') ||
        message.includes('Could not locate the bindings file')
      ) {
        return;
      }
      throw error;
    }
    const registry = new DiscoverRunRegistry(db);

    const run = registry.start('discover-agent');
    for (let i = 0; i < 100; i += 1) {
      registry.append(run.id, `line-${i}`);
    }

    const mid = db
      .prepare('SELECT length(log_text) AS n FROM discover_runs WHERE id = ?')
      .get(run.id) as { n: number };
    expect(mid.n).toBeGreaterThan(0);

    registry.complete(run.id, {
      inserted: 0,
      rediscovered: 0,
      filteredOut: 0,
      duplicates: 0,
      runStatus: 'SEARCH_EXHAUSTED',
    });

    // Simulate restart: new registry with same DB, empty memory.
    const cold = new DiscoverRunRegistry(db);
    const loaded = cold.get(run.id)!;
    expect(loaded.status).toBe('completed');
    expect(loaded.resultStatus).toBe('SEARCH_EXHAUSTED');
    expect(loaded.log.some((l) => l.includes('line-0'))).toBe(true);
    expect(loaded.log.some((l) => l.includes('Finished'))).toBe(true);

    db.close();
  });
});
