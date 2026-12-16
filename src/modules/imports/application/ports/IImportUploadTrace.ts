export type ImportUploadEventLevel = 'info' | 'warn' | 'error';

export interface ImportUploadTraceEventInput {
  level: ImportUploadEventLevel;
  step: string;
  eventType: string;
  message: string;
  payload?: Record<string, unknown>;
}

/** Run-scoped sink for append-only import/repair timeline events. */
export interface IImportUploadTrace {
  append(event: ImportUploadTraceEventInput): Promise<void>;
}
