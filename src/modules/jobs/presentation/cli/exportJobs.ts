import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Job } from '../../../../platform/job-kernel/domain/entities/Job.js';
import type { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import { dayKey, groupJobsByDay } from '../../../../platform/job-kernel/util/groupJobsByDay.js';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Format: month-day-year-time → MM-DD-YYYY-HHMMSS */
export function formatExportTimestamp(date = new Date()): string {
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const year = String(date.getFullYear());
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${month}-${day}-${year}-${time}`;
}

export function serializeJob(job: Job): Record<string, unknown> {
  return {
    id: job.id,
    source: job.source,
    ...(job.externalId !== undefined ? { externalId: job.externalId } : {}),
    title: job.title,
    company: job.company,
    ...(job.location !== undefined ? { location: job.location } : {}),
    ...(job.workplaceType !== undefined ? { workplaceType: job.workplaceType } : {}),
    ...(job.employmentType !== undefined ? { employmentType: job.employmentType } : {}),
    ...(job.salaryMin !== undefined ? { salaryMin: job.salaryMin } : {}),
    ...(job.salaryMax !== undefined ? { salaryMax: job.salaryMax } : {}),
    ...(job.salaryCurrency !== undefined ? { salaryCurrency: job.salaryCurrency } : {}),
    ...(job.sponsorshipStatus !== undefined
      ? { sponsorshipStatus: job.sponsorshipStatus }
      : {}),
    ...(job.sourceUrl !== undefined ? { sourceUrl: job.sourceUrl } : {}),
    ...(job.applicationUrl !== undefined ? { applicationUrl: job.applicationUrl } : {}),
    ...(job.postedAt !== undefined ? { postedAt: job.postedAt.toISOString() } : {}),
    discoveredAt: job.discoveredAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    status: job.status,
  };
}

export function exportJobsToDocs(
  jobs: Job[],
  options: {
    scope: 'today' | 'all';
    status?: JobStatus;
    exportDir?: string;
    now?: Date;
  }
): string {
  const exportDir = options.exportDir ?? join('docs', 'exports');
  mkdirSync(exportDir, { recursive: true });

  const now = options.now ?? new Date();
  const stamp = formatExportTimestamp(now);
  const filename = `jobs-${stamp}.json`;
  const filePath = join(exportDir, filename);

  const byDay = groupJobsByDay(jobs).map((group) => ({
    date: group.date,
    count: group.jobs.length,
    jobs: group.jobs.map(serializeJob),
  }));

  const payload =
    options.scope === 'today'
      ? {
          exportedAt: now.toISOString(),
          scope: 'today' as const,
          day: dayKey(now),
          statusFilter: options.status ?? null,
          count: jobs.length,
          byDay,
        }
      : {
          exportedAt: now.toISOString(),
          scope: 'all' as const,
          statusFilter: options.status ?? null,
          count: jobs.length,
          byDay,
        };

  writeFileSync(filePath, JSON.stringify(payload, null, 2));
  return filePath;
}
