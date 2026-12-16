import { postMultipartFile, request } from './http/client';

export interface ImportUrlsResult {
  read: number;
  invalid: number;
  unique: number;
  inserted: number;
  rediscovered: number;
}

export interface ImportJobsResult {
  read: number;
  invalid: number;
  repaired: number;
  duplicates: number;
  unique: number;
  inserted: number;
  rediscovered: number;
  uploadId?: string;
}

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
  level: 'info' | 'warn' | 'error';
  step: string;
  eventType: string;
  message: string;
  payload: Record<string, unknown> | null;
}

export interface JsonImportUploadDetail extends JsonImportUploadSummary {
  events: JsonImportUploadEvent[];
}

// HTTP adapter for the imports module (file upload + import history).
export class ImportRepository {
  uploadUrlFile(file: File): Promise<ImportUrlsResult> {
    return postMultipartFile<ImportUrlsResult>('/api/imports/url-file', file);
  }

  uploadJsonFile(file: File): Promise<ImportJobsResult> {
    return postMultipartFile<ImportJobsResult>('/api/imports/json-file', file);
  }

  async listImports(limit = 50): Promise<JsonImportUploadSummary[]> {
    const { imports } = await request<{ imports: JsonImportUploadSummary[] }>(
      `/api/imports?limit=${limit}`
    );
    return imports;
  }

  getImport(id: string): Promise<JsonImportUploadDetail> {
    return request<JsonImportUploadDetail>(
      `/api/imports/${encodeURIComponent(id)}`
    );
  }
}

export const importRepository = new ImportRepository();
