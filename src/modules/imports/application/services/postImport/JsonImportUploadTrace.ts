import type {
  IImportUploadTrace,
  ImportUploadTraceEventInput,
} from '../../ports/IImportUploadTrace.js';
import type { IJsonImportUploadStore } from '../../ports/IJsonImportUploadStore.js';

/** Binds append-only timeline events to one upload id. */
export class JsonImportUploadTrace implements IImportUploadTrace {
  constructor(
    private readonly store: IJsonImportUploadStore,
    private readonly uploadId: string
  ) {}

  async append(event: ImportUploadTraceEventInput): Promise<void> {
    await this.store.appendEvent(this.uploadId, event);
  }
}
