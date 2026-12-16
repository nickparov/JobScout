import { describe, expect, it } from 'vitest';
import { InMemoryJsonImportUploadStore } from '../../../../src/modules/imports/infrastructure/persistence/InMemoryJsonImportUploadStore.js';

describe('InMemoryJsonImportUploadStore', () => {
  it('creates uploads, appends ordered events, and finishes with counters', async () => {
    const store = new InMemoryJsonImportUploadStore();
    const upload = await store.createUpload({
      label: 'jobs.json',
      repairBatchSize: 5,
      repairConcurrency: 4,
    });
    expect(upload.status).toBe('running');

    await Promise.all([
      store.appendEvent(upload.id, {
        level: 'info',
        step: 'import',
        eventType: 'started',
        message: 'start',
      }),
      store.appendEvent(upload.id, {
        level: 'warn',
        step: 'import',
        eventType: 'entry_invalid',
        message: 'bad row',
        payload: { index: 1 },
      }),
    ]);

    const finished = await store.finishUpload(upload.id, {
      status: 'completed',
      counters: {
        read: 2,
        invalid: 1,
        repaired: 0,
        duplicates: 0,
        unique: 1,
        inserted: 1,
        rediscovered: 0,
      },
    });
    expect(finished.status).toBe('completed');
    expect(finished.counters.read).toBe(2);

    const detail = await store.getUploadWithEvents(upload.id);
    expect(detail?.events).toHaveLength(2);
    expect(detail?.events.map((e) => e.seq)).toEqual([1, 2]);
    expect(detail?.events[1]?.payload).toEqual({ index: 1 });

    const listed = await store.listUploads();
    expect(listed[0]?.id).toBe(upload.id);
  });
});
