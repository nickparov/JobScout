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

function nowIso(): string {
  return new Date().toISOString();
}

type UploadRecord = JsonImportUploadSummary & {
  events: JsonImportUploadEvent[];
};

/** In-memory upload/event store for unit tests. */
export class InMemoryJsonImportUploadStore implements IJsonImportUploadStore {
  private readonly uploads = new Map<string, UploadRecord>();
  private readonly appendTail = new Map<string, Promise<unknown>>();

  async createUpload(
    input: CreateJsonImportUploadInput
  ): Promise<JsonImportUploadSummary> {
    const startedAt = nowIso();
    const summary: JsonImportUploadSummary = {
      id: randomUUID(),
      label: input.label,
      status: 'running',
      startedAt,
      finishedAt: null,
      error: null,
      counters: {
        read: 0,
        invalid: 0,
        repaired: 0,
        duplicates: 0,
        unique: 0,
        inserted: 0,
        rediscovered: 0,
      },
      repairBatchSize: input.repairBatchSize,
      repairConcurrency: input.repairConcurrency,
      updatedAt: startedAt,
    };
    this.uploads.set(summary.id, { ...summary, events: [] });
    return { ...summary };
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
      const upload = this.uploads.get(uploadId);
      if (!upload) throw new Error(`Import upload not found: ${uploadId}`);
      const createdAt = nowIso();
      const row: JsonImportUploadEvent = {
        id: randomUUID(),
        uploadId,
        seq: upload.events.length + 1,
        createdAt,
        level: event.level,
        step: event.step,
        eventType: event.eventType,
        message: event.message,
        payload: event.payload ?? null,
      };
      upload.events.push(row);
      upload.updatedAt = createdAt;
      return { ...row, payload: row.payload ? { ...row.payload } : null };
    } finally {
      release();
    }
  }

  async finishUpload(
    uploadId: string,
    input: FinishJsonImportUploadInput
  ): Promise<JsonImportUploadSummary> {
    const upload = this.uploads.get(uploadId);
    if (!upload) throw new Error(`Import upload not found: ${uploadId}`);
    const finishedAt = nowIso();
    upload.status = input.status;
    upload.finishedAt = finishedAt;
    upload.error = input.error ?? null;
    upload.counters = { ...input.counters };
    upload.updatedAt = finishedAt;
    return this.toSummary(upload);
  }

  async listUploads(limit = 50): Promise<JsonImportUploadSummary[]> {
    return [...this.uploads.values()]
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, Math.max(1, Math.min(limit, 200)))
      .map((row) => this.toSummary(row));
  }

  async getUploadWithEvents(
    uploadId: string
  ): Promise<JsonImportUploadDetail | null> {
    const upload = this.uploads.get(uploadId);
    if (!upload) return null;
    return {
      ...this.toSummary(upload),
      events: upload.events.map((event) => ({
        ...event,
        payload: event.payload ? { ...event.payload } : null,
      })),
    };
  }

  private toSummary(upload: UploadRecord): JsonImportUploadSummary {
    return {
      id: upload.id,
      label: upload.label,
      status: upload.status,
      startedAt: upload.startedAt,
      finishedAt: upload.finishedAt,
      error: upload.error,
      counters: { ...upload.counters },
      repairBatchSize: upload.repairBatchSize,
      repairConcurrency: upload.repairConcurrency,
      updatedAt: upload.updatedAt,
    };
  }
}
