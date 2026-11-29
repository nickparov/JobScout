import type { Job } from '../../domain/entities/Job.js';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local calendar day key: YYYY-MM-DD */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export interface JobsByDay {
  date: string;
  jobs: Job[];
}

/** Bucket jobs by discoveredAt local day; newest day first. */
export function groupJobsByDay(jobs: Job[]): JobsByDay[] {
  const buckets = new Map<string, Job[]>();
  for (const job of jobs) {
    const key = dayKey(job.discoveredAt);
    const list = buckets.get(key);
    if (list) list.push(job);
    else buckets.set(key, [job]);
  }

  const groups: JobsByDay[] = [...buckets.entries()].map(([date, dayJobs]) => ({
    date,
    jobs: [...dayJobs].sort(
      (a, b) => b.discoveredAt.getTime() - a.discoveredAt.getTime()
    ),
  }));

  groups.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return groups;
}

/** Jobs whose discoveredAt falls on the local calendar day of `day`. */
export function filterJobsForLocalDay(jobs: Job[], day: Date = new Date()): Job[] {
  const target = dayKey(day);
  return jobs.filter((job) => dayKey(job.discoveredAt) === target);
}

export function computeJobStats(jobs: Job[]): {
  total: number;
  byStatus: Record<string, number>;
  withApplicationUrl: number;
  withoutApplicationUrl: number;
} {
  const byStatus: Record<string, number> = {};
  let withApplicationUrl = 0;
  let withoutApplicationUrl = 0;
  for (const job of jobs) {
    byStatus[job.status] = (byStatus[job.status] ?? 0) + 1;
    if (job.applicationUrl) withApplicationUrl += 1;
    else withoutApplicationUrl += 1;
  }
  return {
    total: jobs.length,
    byStatus,
    withApplicationUrl,
    withoutApplicationUrl,
  };
}
