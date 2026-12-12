import type {
  ImportUploadEventLevel,
  ImportUploadTraceEventInput,
} from './IImportUploadTrace.js';

export type JsonImportUploadStatus = 'running' | 'completed' | 'failed';

export interface JsonImportUploadCounters {
  read: number;
  invalid: number;
  repaired: number;
  duplicates: number;
  unique: number;
  inserted: number;
  rediscovered: number;
}

export interface JsonImportUploadSummary {
  id: string;
  label: string;
  status: JsonImportUploadStatus;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  counters: JsonImportUploadCounters;
  repairBatchSize: number;
  repairConcurrency: number;
  updatedAt: string;
}

export interface JsonImportUploadEvent {
  id: string;
  uploadId: string;
  seq: number;
  createdAt: string;
  level: ImportUploadEventLevel;
  step: string;
  eventType: string;
  message: string;
  payload: Record<string, unknown> | null;
}

export interface JsonImportUploadDetail extends JsonImportUploadSummary {
  events: JsonImportUploadEvent[];
}

export interface CreateJsonImportUploadInput {
  label: string;
  repairBatchSize: number;
  repairConcurrency: number;
}

export interface FinishJsonImportUploadInput {
  status: 'completed' | 'failed';
  counters: JsonImportUploadCounters;
  error?: string | null;
}

export interface IJsonImportUploadStore {
  createUpload(input: CreateJsonImportUploadInput): Promise<JsonImportUploadSummary>;
  appendEvent(
    uploadId: string,
    event: ImportUploadTraceEventInput
  ): Promise<JsonImportUploadEvent>;
  finishUpload(
    uploadId: string,
    input: FinishJsonImportUploadInput
  ): Promise<JsonImportUploadSummary>;
  listUploads(limit?: number): Promise<JsonImportUploadSummary[]>;
  getUploadWithEvents(uploadId: string): Promise<JsonImportUploadDetail | null>;
}
