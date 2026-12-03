import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { DiscoveredJob } from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../platform/job-kernel/domain/enums/JobSource.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import {
  companyFromApplicationUrl,
  normalizeImportUrl,
} from '../util/normalizeImportUrl.js';

export interface ImportJobsFromUrlFileInput {
  filePath?: string;
  /** Raw JSON text (API uploads). Exactly one of filePath / content required. */
  content?: string;
}

export interface ImportJobsFromUrlFileResult {
  read: number;
  invalid: number;
  unique: number;
  inserted: number;
  rediscovered: number;
}

function externalIdForUrl(applicationUrl: string): string {
  return createHash('sha256').update(applicationUrl).digest('hex').slice(0, 32);
}

function toDiscoveredJob(entry: {
  applicationUrl: string;
  sourceUrl?: string;
  unwrapped: boolean;
}): DiscoveredJob {
  return {
    source: JobSource.EXTERNAL,
    externalId: externalIdForUrl(entry.applicationUrl),
    title: 'Imported job',
    company: companyFromApplicationUrl(entry.applicationUrl),
    applicationUrl: entry.applicationUrl,
    ...(entry.sourceUrl ? { sourceUrl: entry.sourceUrl } : {}),
    applicationDestination: entry.unwrapped ? 'redirect' : 'direct',
  };
}

async function resolveRawJson(input: ImportJobsFromUrlFileInput): Promise<{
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

export class ImportJobsFromUrlFile {
  constructor(private readonly repository: IJobRepository) {}

  async execute(input: ImportJobsFromUrlFileInput): Promise<ImportJobsFromUrlFileResult> {
    const { raw, label } = await resolveRawJson(input);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      throw new Error(`Invalid JSON in ${label}`);
    }

    if (!Array.isArray(parsed)) {
      throw new Error('Import file must be a JSON array of URL strings');
    }

    let read = 0;
    let invalid = 0;
    const byUrl = new Map<
      string,
      { applicationUrl: string; sourceUrl?: string; unwrapped: boolean }
    >();

    for (const entry of parsed) {
      read += 1;
      if (typeof entry !== 'string') {
        invalid += 1;
        continue;
      }
      const normalized = normalizeImportUrl(entry);
      if (!normalized) {
        invalid += 1;
        continue;
      }
      if (byUrl.has(normalized.applicationUrl)) continue;
      byUrl.set(normalized.applicationUrl, normalized);
    }

    let inserted = 0;
    let rediscovered = 0;
    for (const item of byUrl.values()) {
      const saved = await this.repository.upsertDiscoveredJob(toDiscoveredJob(item));
      if (saved.inserted) inserted += 1;
      else rediscovered += 1;
    }

    return {
      read,
      invalid,
      unique: byUrl.size,
      inserted,
      rediscovered,
    };
  }
}
