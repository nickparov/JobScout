import type { DiscoveredJob } from '../../../../platform/job-kernel/domain/entities/Job.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import { JobDeduplicationService } from '../../../../platform/job-kernel/application/services/JobDeduplicationService.js';
import { logger } from '../../../../platform/logging/logger.js';
import type { IJsonImportUploadStore } from '../ports/IJsonImportUploadStore.js';
import {
  LLM_BATCH_REPAIR_CONCURRENCY,
  LLM_BATCH_REPAIR_SIZE,
} from '../services/postImport/LlmBatchRepairStep.js';
import { JsonImportUploadTrace } from '../services/postImport/JsonImportUploadTrace.js';
import { PostImportJobRepairService } from '../services/postImport/PostImportJobRepairService.js';
import type { ImproperImportEntry } from '../services/postImport/types.js';
import { assignImportStatus } from '../util/assignImportStatus.js';
import { importEntryIdentity } from '../util/importEntryIdentity.js';
import { parseJobImportEntry } from '../util/parseJobImportEntry.js';
import {
  resolveImportRawJson,
  type ImportRawJsonInput,
} from '../util/resolveImportRawJson.js';

export type ImportJobsFromJsonFileInput = ImportRawJsonInput;

export interface ImportJobsFromJsonFileResult {
  read: number;
  invalid: number;
  repaired: number;
  duplicates: number;
  unique: number;
  inserted: number;
  rediscovered: number;
  uploadId?: string;
}

/** Import a JSON array of Job-shaped objects (no system fields); status is calculated. */
export class ImportJobsFromJsonFile {
  constructor(
    private readonly repository: IJobRepository,
    private readonly postImportRepair = new PostImportJobRepairService(),
    private readonly uploadStore?: IJsonImportUploadStore,
    private readonly repairBatchSize = LLM_BATCH_REPAIR_SIZE,
    private readonly repairConcurrency = LLM_BATCH_REPAIR_CONCURRENCY,
    private readonly deduplicationService = new JobDeduplicationService()
  ) {}

  async execute(
    input: ImportJobsFromJsonFileInput
  ): Promise<ImportJobsFromJsonFileResult> {
    const { raw, label } = await resolveImportRawJson(input);

    const upload = this.uploadStore
      ? await this.uploadStore.createUpload({
          label,
          repairBatchSize: this.repairBatchSize,
          repairConcurrency: this.repairConcurrency,
        })
      : null;
    const trace = upload
      ? new JsonImportUploadTrace(this.uploadStore!, upload.id)
      : undefined;

    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw) as unknown;
      } catch {
        throw new Error(`Invalid JSON in ${label}`);
      }

      if (!Array.isArray(parsed)) {
        throw new Error('Import file must be a JSON array of job objects');
      }

      logger.info({ label, entryCount: parsed.length }, 'JSON job import started');
      await trace?.append({
        level: 'info',
        step: 'import',
        eventType: 'started',
        message: `Import started (${parsed.length} entries)`,
        payload: { label, entryCount: parsed.length },
      });

      const passed: DiscoveredJob[] = [];
      const improper: ImproperImportEntry[] = [];
      let read = 0;

      for (const entry of parsed) {
        read += 1;
        const index = read;
        const parsedEntry = parseJobImportEntry(entry);
        if (!parsedEntry.ok) {
          improper.push({ index, raw: entry, reason: parsedEntry.reason });
          logger.warn(
            { index, reason: parsedEntry.reason, ...importEntryIdentity(entry) },
            'JSON job import entry invalid'
          );
          await trace?.append({
            level: 'warn',
            step: 'import',
            eventType: 'entry_invalid',
            message: `Entry ${index} invalid: ${parsedEntry.reason}`,
            payload: { index, reason: parsedEntry.reason, ...importEntryIdentity(entry) },
          });
          continue;
        }
        passed.push(parsedEntry.job);
      }

      logger.info({ improper: improper.length }, 'JSON job import improper entries');
      const repairResult = await this.postImportRepair.execute(
        improper,
        trace ? { trace } : {}
      );
      const repairedCount = repairResult.repaired.length;

      for (const leftover of repairResult.improper) {
        logger.warn(
          {
            index: leftover.index,
            reason: leftover.reason,
            ...importEntryIdentity(leftover.raw),
          },
          'JSON job import entry remained invalid after repair'
        );
        await trace?.append({
          level: 'warn',
          step: 'import',
          eventType: 'entry_still_invalid',
          message: `Entry ${leftover.index} remained invalid after repair`,
          payload: {
            index: leftover.index,
            reason: leftover.reason,
            ...importEntryIdentity(leftover.raw),
          },
        });
      }

      this.deduplicationService.reset();

      let duplicates = 0;
      const eligible: DiscoveredJob[] = [];
      for (const job of [...passed, ...repairResult.repaired]) {
        if (this.deduplicationService.isDuplicate(job)) {
          duplicates += 1;
          logger.info(
            {
              applicationUrl: job.applicationUrl,
              title: job.title,
              company: job.company,
            },
            'JSON job import entry duplicate'
          );
          await trace?.append({
            level: 'info',
            step: 'import',
            eventType: 'duplicate',
            message: `Duplicate skipped: ${job.title}`,
            payload: {
              applicationUrl: job.applicationUrl,
              title: job.title,
              company: job.company,
            },
          });
          continue;
        }
        eligible.push(job);
      }

      let inserted = 0;
      let rediscovered = 0;
      for (const job of eligible) {
        const preferredStatus = assignImportStatus(job);
        const saved = await this.repository.upsertDiscoveredJob(job, {
          preferredStatus,
        });
        if (saved.inserted) inserted += 1;
        else rediscovered += 1;
      }

      const result: ImportJobsFromJsonFileResult = {
        read,
        invalid: repairResult.improper.length,
        repaired: repairedCount,
        duplicates,
        unique: eligible.length,
        inserted,
        rediscovered,
        ...(upload ? { uploadId: upload.id } : {}),
      };

      if (upload && this.uploadStore) {
        await trace?.append({
          level: 'info',
          step: 'import',
          eventType: 'finished',
          message: 'Import completed',
          payload: { ...result },
        });
        await this.uploadStore.finishUpload(upload.id, {
          status: 'completed',
          counters: {
            read: result.read,
            invalid: result.invalid,
            repaired: result.repaired,
            duplicates: result.duplicates,
            unique: result.unique,
            inserted: result.inserted,
            rediscovered: result.rediscovered,
          },
        });
      }

      logger.info({ label, ...result }, 'JSON job import finished');
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (upload && this.uploadStore) {
        await trace?.append({
          level: 'error',
          step: 'import',
          eventType: 'failed',
          message,
        });
        await this.uploadStore.finishUpload(upload.id, {
          status: 'failed',
          counters: {
            read: 0,
            invalid: 0,
            repaired: 0,
            duplicates: 0,
            unique: 0,
            inserted: 0,
            rediscovered: 0,
          },
          error: message,
        });
      }
      throw error;
    }
  }
}
