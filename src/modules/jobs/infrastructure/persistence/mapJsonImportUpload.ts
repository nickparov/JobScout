import type {
  JsonImportUploadDetail,
  JsonImportUploadEvent,
  JsonImportUploadSummary,
} from '../../application/ports/IJsonImportUploadStore.js';
import type { JsonImportUploadEventModel } from './JsonImportUploadEventModel.js';
import type { JsonImportUploadModel } from './JsonImportUploadModel.js';

export function mapUploadSummary(
  row: JsonImportUploadModel
): JsonImportUploadSummary {
  return {
    id: row.id,
    label: row.label,
    status: row.status as JsonImportUploadSummary['status'],
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    error: row.error,
    counters: {
      read: row.read,
      invalid: row.invalid,
      repaired: row.repaired,
      duplicates: row.duplicates,
      unique: row.unique_count,
      inserted: row.inserted,
      rediscovered: row.rediscovered,
    },
    repairBatchSize: row.repair_batch_size,
    repairConcurrency: row.repair_concurrency,
    updatedAt: row.updated_at,
  };
}

export function mapUploadEvent(
  row: JsonImportUploadEventModel
): JsonImportUploadEvent {
  let payload: Record<string, unknown> | null = null;
  if (row.payload_json) {
    try {
      payload = JSON.parse(row.payload_json) as Record<string, unknown>;
    } catch {
      payload = { raw: row.payload_json };
    }
  }
  return {
    id: row.id,
    uploadId: row.upload_id,
    seq: row.seq,
    createdAt: row.created_at,
    level: row.level as JsonImportUploadEvent['level'],
    step: row.step,
    eventType: row.event_type,
    message: row.message,
    payload,
  };
}

export function mapUploadDetail(
  row: JsonImportUploadModel,
  events: JsonImportUploadEventModel[]
): JsonImportUploadDetail {
  return {
    ...mapUploadSummary(row),
    events: events.map(mapUploadEvent),
  };
}
