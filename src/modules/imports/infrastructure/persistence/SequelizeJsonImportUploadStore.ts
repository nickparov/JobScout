import { randomUUID } from 'node:crypto';
import type {
  CreateJsonImportUploadInput,
  FinishJsonImportUploadInput,
  IJsonImportUploadStore,
  JsonImportUploadDetail,
  JsonImportUploadEvent,
  JsonImportUploadSummary,
} from '../../application/ports/IJsonImportUploadStore.js';
import type { ImportUploadTraceEventInput } from '../../application/ports/IImportUploadTrace.js';
import { JsonImportUploadEventModel } from './JsonImportUploadEventModel.js';
import { JsonImportUploadModel } from './JsonImportUploadModel.js';
import {
  mapUploadDetail,
  mapUploadEvent,
  mapUploadSummary,
} from './mapJsonImportUpload.js';

function nowIso(): string {
  return new Date().toISOString();
}

export class SequelizeJsonImportUploadStore implements IJsonImportUploadStore {
  /** Serialize per-upload appends so parallel repair workers do not collide on seq. */
  private readonly appendTail = new Map<string, Promise<unknown>>();

  async createUpload(
    input: CreateJsonImportUploadInput
  ): Promise<JsonImportUploadSummary> {
    const startedAt = nowIso();
    const row = await JsonImportUploadModel.create({
      id: randomUUID(),
      label: input.label,
      status: 'running',
      started_at: startedAt,
      finished_at: null,
      error: null,
      read: 0,
      invalid: 0,
      repaired: 0,
      duplicates: 0,
      unique_count: 0,
      inserted: 0,
      rediscovered: 0,
      repair_batch_size: input.repairBatchSize,
      repair_concurrency: input.repairConcurrency,
      updated_at: startedAt,
    });
    return mapUploadSummary(row);
  }

  async appendEvent(
    uploadId: string,
    event: ImportUploadTraceEventInput
  ): Promise<JsonImportUploadEvent> {
    const previous = this.appendTail.get(uploadId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.appendTail.set(
      uploadId,
      previous.catch(() => undefined).then(() => gate)
    );
    await previous.catch(() => undefined);
    try {
      const maxSeq = await JsonImportUploadEventModel.max('seq', {
        where: { upload_id: uploadId },
      });
      const seq =
        typeof maxSeq === 'number' && Number.isFinite(maxSeq) ? maxSeq + 1 : 1;
      const createdAt = nowIso();
      const row = await JsonImportUploadEventModel.create({
        id: randomUUID(),
        upload_id: uploadId,
        seq,
        created_at: createdAt,
        level: event.level,
        step: event.step,
        event_type: event.eventType,
        message: event.message,
        payload_json: event.payload ? JSON.stringify(event.payload) : null,
      });
      await JsonImportUploadModel.update(
        { updated_at: createdAt },
        { where: { id: uploadId } }
      );
      return mapUploadEvent(row);
    } finally {
      release();
    }
  }

  async finishUpload(
    uploadId: string,
    input: FinishJsonImportUploadInput
  ): Promise<JsonImportUploadSummary> {
    const finishedAt = nowIso();
    const row = await JsonImportUploadModel.findByPk(uploadId);
    if (!row) {
      throw new Error(`Import upload not found: ${uploadId}`);
    }
    row.status = input.status;
    row.finished_at = finishedAt;
    row.error = input.error ?? null;
    row.read = input.counters.read;
    row.invalid = input.counters.invalid;
    row.repaired = input.counters.repaired;
    row.duplicates = input.counters.duplicates;
    row.unique_count = input.counters.unique;
    row.inserted = input.counters.inserted;
    row.rediscovered = input.counters.rediscovered;
    row.updated_at = finishedAt;
    await row.save();
    return mapUploadSummary(row);
  }

  async listUploads(limit = 50): Promise<JsonImportUploadSummary[]> {
    const rows = await JsonImportUploadModel.findAll({
      order: [['started_at', 'DESC']],
      limit: Math.max(1, Math.min(limit, 200)),
    });
    return rows.map(mapUploadSummary);
  }

  async getUploadWithEvents(
    uploadId: string
  ): Promise<JsonImportUploadDetail | null> {
    const row = await JsonImportUploadModel.findByPk(uploadId);
    if (!row) return null;
    const events = await JsonImportUploadEventModel.findAll({
      where: { upload_id: uploadId },
      order: [['seq', 'ASC']],
    });
    return mapUploadDetail(row, events);
  }
}
