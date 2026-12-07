import { readFile } from 'node:fs/promises';
import type { DiscoveredJob } from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import { JobDeduplicationService } from '../../../../platform/job-kernel/application/services/JobDeduplicationService.js';
import { parseJobImportEntry } from '../util/parseJobImportEntry.js';

export interface ImportJobsFromJsonFileInput {
  filePath?: string;
  /** Raw JSON text (API uploads). Exactly one of filePath / content required. */
  content?: string;
}

export interface ImportJobsFromJsonFileResult {
  read: number;
  invalid: number;
  duplicates: number;
  unique: number;
  inserted: number;
  rediscovered: number;
}

function assignImportStatus(job: DiscoveredJob): JobStatus {
  return job.applicationUrl ? JobStatus.PENDING : JobStatus.DISCOVERED;
}

async function resolveRawJson(input: ImportJobsFromJsonFileInput): Promise<{
  raw: string;
  label: string;
}> {
  const hasPath = Boolean(input.filePath);
  const hasContent = input.content !== undefined;

  if (hasPath === hasContent) {
    throw new Error('Provide exactly one of filePath or content');
  }

  if (hasContent) {
    return { raw: input.content as string, label: 'upload' };
  }

  const filePath = input.filePath as string;
  return { raw: await readFile(filePath, 'utf8'), label: filePath };
}

/** Import a JSON array of Job-shaped objects (no system fields); status is calculated. */
export class ImportJobsFromJsonFile {
  constructor(
    private readonly repository: IJobRepository,
    private readonly deduplicationService = new JobDeduplicationService()
  ) {}

  async execute(input: ImportJobsFromJsonFileInput): Promise<ImportJobsFromJsonFileResult> {
    const { raw, label } = await resolveRawJson(input);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      throw new Error(`Invalid JSON in ${label}`);
    }

    if (!Array.isArray(parsed)) {
      throw new Error('Import file must be a JSON array of job objects');
    }

    this.deduplicationService.reset();

    let read = 0;
    let invalid = 0;
    let duplicates = 0;
    const eligible: DiscoveredJob[] = [];

    for (const entry of parsed) {
      read += 1;
      const job = parseJobImportEntry(entry);
      if (!job) {
        invalid += 1;
        continue;
      }
      if (this.deduplicationService.isDuplicate(job)) {
        duplicates += 1;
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

    return {
      read,
      invalid,
      duplicates,
      unique: eligible.length,
      inserted,
      rediscovered,
    };
  }
}
