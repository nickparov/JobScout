import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { initSequelizeModels } from '../../src/initSequelizeModels.js';
import { SequelizeJsonImportUploadStore } from '../../src/modules/imports/infrastructure/persistence/SequelizeJsonImportUploadStore.js';
import { openSequelize } from '../../src/platform/persistence/sequelize.js';

describe('SequelizeJsonImportUploadStore', () => {
  let close: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (close) {
      await close();
      close = null;
    }
  });

  it('persists upload rows and event timelines across reloads', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-import-upload-'));
    const dbPath = join(dir, 'test.db');
    const sequelize = await openSequelize(dbPath, {
      initModels: initSequelizeModels,
    });
    close = () => sequelize.close();

    const store = new SequelizeJsonImportUploadStore();
    const upload = await store.createUpload({
      label: 'paste',
      repairBatchSize: 5,
      repairConcurrency: 4,
    });
    await store.appendEvent(upload.id, {
      level: 'info',
      step: 'llm-batch-repair',
      eventType: 'batch_request',
      message: 'batch 1',
      payload: { indexes: [1, 2] },
    });
    await store.finishUpload(upload.id, {
      status: 'completed',
      counters: {
        read: 2,
        invalid: 0,
        repaired: 2,
        duplicates: 0,
        unique: 2,
        inserted: 2,
        rediscovered: 0,
      },
    });

    const cold = new SequelizeJsonImportUploadStore();
    const detail = await cold.getUploadWithEvents(upload.id);
    expect(detail?.label).toBe('paste');
    expect(detail?.status).toBe('completed');
    expect(detail?.counters.repaired).toBe(2);
    expect(detail?.events).toHaveLength(1);
    expect(detail?.events[0]?.eventType).toBe('batch_request');
    expect(detail?.events[0]?.payload).toEqual({ indexes: [1, 2] });
  });
});
