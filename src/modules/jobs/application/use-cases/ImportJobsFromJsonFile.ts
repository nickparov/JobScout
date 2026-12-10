import type { DiscoveredJob } from '../../../../platform/job-kernel/domain/entities/Job.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import { JobDeduplicationService } from '../../../../platform/job-kernel/application/services/JobDeduplicationService.js';
import { logger } from '../../../../platform/logging/logger.js';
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
}

/** Import a JSON array of Job-shaped objects (no system fields); status is calculated. */
export class ImportJobsFromJsonFile {
  constructor(
    private readonly repository: IJobRepository,
    private readonly postImportRepair = new PostImportJobRepairService(),
    private readonly deduplicationService = new JobDeduplicationService()
  ) {}

  async execute(input: ImportJobsFromJsonFileInput): Promise<ImportJobsFromJsonFileResult> {
    const { raw, label } = await resolveImportRawJson(input);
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
        continue;
      }
      passed.push(parsedEntry.job);
    }

    logger.info({ improper: improper }, 'JSON job import improper entries');
    const repairResult = await this.postImportRepair.execute(improper);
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
        continue;
      }
      eligible.push(job);
    }

    let inserted = 0;
    let rediscovered = 0;
    for (const job of eligible) {
      const preferredStatus = assignImportStatus(job);
      const saved = await this.repository.upsertDiscoveredJob(job, { preferredStatus });
      if (saved.inserted) inserted += 1;
      else rediscovered += 1;
    }

    const result = {
      read,
      invalid: repairResult.improper.length,
      repaired: repairedCount,
      duplicates,
      unique: eligible.length,
      inserted,
      rediscovered,
    };
    logger.info({ label, ...result }, 'JSON job import finished');
    return result;
  }
}
