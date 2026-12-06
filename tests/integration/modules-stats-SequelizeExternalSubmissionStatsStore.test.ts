import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { initSequelizeModels } from '../../src/initSequelizeModels.js';
import { openSequelize } from '../../src/platform/persistence/sequelize.js';
import { SequelizeExternalSubmissionStatsStore } from '../../src/modules/stats/infrastructure/persistence/SequelizeExternalSubmissionStatsStore.js';

describe('SequelizeExternalSubmissionStatsStore', () => {
  const dirs: string[] = [];
  const sequelizes: Awaited<ReturnType<typeof openSequelize>>[] = [];

  afterEach(async () => {
    for (const s of sequelizes.splice(0)) {
      await s.close();
    }
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('increments a day and reloads across store instances', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-ext-'));
    dirs.push(dir);
    const sequelize = await openSequelize(join(dir, 'jobs.db'), {
      initModels: initSequelizeModels,
    });
    sequelizes.push(sequelize);

    const store = new SequelizeExternalSubmissionStatsStore();
    expect(await store.adjustDay('2026-12-01', 15)).toEqual({
      day: '2026-12-01',
      count: 15,
    });
    expect(await store.adjustDay('2026-12-01', 3)).toEqual({
      day: '2026-12-01',
      count: 18,
    });
    expect(await store.adjustDay('2026-12-01', -5)).toEqual({
      day: '2026-12-01',
      count: 13,
    });
    expect(await store.adjustDay('2026-12-01', -100)).toEqual({
      day: '2026-12-01',
      count: 0,
    });
    expect(await store.adjustDay('2026-12-02', -3)).toEqual({
      day: '2026-12-02',
      count: 0,
    });

    const cold = new SequelizeExternalSubmissionStatsStore();
    const between = await cold.getCountsBetween('2026-12-01', '2026-12-01');
    expect(between).toEqual([{ day: '2026-12-01', count: 0 }]);
  });
});
