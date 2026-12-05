import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { initSequelizeModels } from '../../../../src/initSequelizeModels.js';
import { DiscoverRunModel } from '../../../../src/modules/discovery/infrastructure/persistence/DiscoverRunModel.js';
import { DiscoverRunRegistry } from '../../../../src/modules/discovery/infrastructure/runs/DiscoverRunRegistry.js';
import { openSequelize } from '../../../../src/platform/persistence/sequelize.js';

describe('DiscoverRunRegistry', () => {
  it('allows one active run and completes with counters', async () => {
    const registry = new DiscoverRunRegistry();
    const run = await registry.start();
    expect(run.status).toBe('running');
    expect(run.type).toBe('discover');
    await expect(registry.start()).rejects.toThrow(/already in progress/);

    registry.bumpInserted(run.id);
    await registry.complete(run.id, {
      inserted: 1,
      rediscovered: 0,
      filteredOut: 2,
      duplicates: 0,
      runStatus: 'COMPLETED_TARGET_MET',
    });

    const done = (await registry.get(run.id))!;
    expect(done.status).toBe('completed');
    expect(done.counters.inserted).toBe(1);
    expect(registry.hasActive()).toBe(false);
  });

  it('supports cancel and shared active lock', async () => {
    const registry = new DiscoverRunRegistry();
    const run = await registry.start('discover');
    expect(run.type).toBe('discover');
    expect(registry.getAbortSignal(run.id)?.aborted).toBe(false);

    await expect(registry.start('discover')).rejects.toThrow(/already in progress/);

    const cancelling = (await registry.requestCancel(run.id))!;
    expect(cancelling.status).toBe('cancelling');
    expect(registry.getAbortSignal(run.id)?.aborted).toBe(true);

    await registry.complete(run.id, {
      inserted: 0,
      rediscovered: 0,
      filteredOut: 0,
      duplicates: 0,
      runStatus: 'CANCELLED',
    });
    expect(registry.hasActive()).toBe(false);
  });
});

describe('DiscoverRunRegistry SQLite persistence', () => {
  let dir: string;

  afterEach(async () => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('flushes buffered logs and hydrates get() after memory eviction', async () => {
    dir = mkdtempSync(join(tmpdir(), 'jobscout-runs-'));
    const sequelize = await openSequelize(join(dir, 'test.db'), {
      initModels: initSequelizeModels,
    });
    const registry = new DiscoverRunRegistry(sequelize);

    const run = await registry.start('discover');
    for (let i = 0; i < 100; i += 1) {
      await registry.append(run.id, `line-${i}`);
    }

    const mid = await DiscoverRunModel.findByPk(run.id);
    expect(mid?.log_text.length ?? 0).toBeGreaterThan(0);

    await registry.complete(run.id, {
      inserted: 0,
      rediscovered: 0,
      filteredOut: 0,
      duplicates: 0,
      runStatus: 'COMPLETED_TARGET_MET',
    });

    // Simulate restart: new registry with same DB, empty memory.
    const cold = new DiscoverRunRegistry(sequelize);
    const loaded = (await cold.get(run.id))!;
    expect(loaded.status).toBe('completed');
    expect(loaded.resultStatus).toBe('COMPLETED_TARGET_MET');
    expect(loaded.log.some((l) => l.includes('line-0'))).toBe(true);
    expect(loaded.log.some((l) => l.includes('Finished'))).toBe(true);

    await sequelize.close();
  });
});
