import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Job } from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import { filterJobsForLocalDay, groupJobsByDay } from '../../../../platform/job-kernel/util/groupJobsByDay.js';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local day label: M/D/YYYY */
export function formatMdY(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
}

export function withApplicationUrl(jobs: Job[]): Job[] {
  return jobs.filter((job) => Boolean(job.applicationUrl));
}

export function formatApplied(job: Job): 'yes' | 'no' {
  return job.status === JobStatus.SUBMITTED ? 'yes' : 'no';
}

export function formatCompanyApplyEntry(job: Job): string {
  return `${job.company}\n${job.applicationUrl}\napplied: ${formatApplied(job)}`;
}

export function formatCompanyApplyList(jobs: Job[]): string {
  return withApplicationUrl(jobs)
    .map((job) => formatCompanyApplyEntry(job))
    .join('\n\n');
}

export function formatCompanyApplyListByDay(jobs: Job[]): string {
  const groups = groupJobsByDay(withApplicationUrl(jobs));
  const parts: string[] = [];
  for (const group of groups) {
    const label = formatMdY(new Date(`${group.date}T12:00:00`));
    parts.push(`=== ${label} ===`);
    parts.push(formatCompanyApplyList(group.jobs));
  }
  return parts.filter(Boolean).join('\n\n');
}

export function printDiscoverStats(jobs: Job[], scope: 'today' | 'all'): void {
  const filtered = withApplicationUrl(
    scope === 'today' ? filterJobsForLocalDay(jobs) : jobs
  );

  if (scope === 'today') {
    console.log(`Discover stats for ${formatMdY(new Date())}`);
    console.log(`Jobs with apply URL: ${filtered.length}\n`);
    const body = formatCompanyApplyList(filtered);
    console.log(body.length > 0 ? body : '(none)');
    return;
  }

  console.log('Discover stats (all days)\n');
  const body = formatCompanyApplyListByDay(filtered);
  console.log(body.length > 0 ? body : '(none)');
}

export function exportDiscoverCompanyList(
  jobs: Job[],
  options: {
    scope: 'today' | 'all';
    exportDir?: string;
    now?: Date;
    /** Drop jobs whose status is in this list (e.g. `[SUBMITTED]`). */
    excludeStatuses?: readonly JobStatus[];
    /** Filename prefix before the timestamp (default `discover`). */
    filenamePrefix?: string;
    /** Header label after “Discover export — …” */
    headerLabel?: string;
  }
): string {
  const now = options.now ?? new Date();
  const exportDir = options.exportDir ?? join('docs', 'exports');
  mkdirSync(exportDir, { recursive: true });

  const stamp = `${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${now.getFullYear()}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const prefix = options.filenamePrefix ?? 'discover';
  const filePath = join(exportDir, `${prefix}-${stamp}.txt`);

  const excluded = new Set(options.excludeStatuses ?? []);
  let sourceJobs =
    options.scope === 'today' ? filterJobsForLocalDay(jobs, now) : jobs;
  if (excluded.size > 0) {
    sourceJobs = sourceJobs.filter((job) => !excluded.has(job.status));
  }

  const body =
    options.scope === 'today'
      ? formatCompanyApplyList(sourceJobs)
      : formatCompanyApplyListByDay(sourceJobs);

  const header =
    options.scope === 'today'
      ? `Discover export — ${options.headerLabel ?? formatMdY(now)}\n\n`
      : `Discover export — ${options.headerLabel ?? 'all days'}\n\n`;

  writeFileSync(filePath, `${header}${body.length > 0 ? body : '(none)'}\n`);
  return filePath;
}
