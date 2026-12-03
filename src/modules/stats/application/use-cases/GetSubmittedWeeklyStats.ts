import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import type { IExternalSubmissionStatsStore } from '../ports/IExternalSubmissionStatsStore.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import { localDayKey } from '../services/localDayKey.js';

export interface SubmittedDayCount {
  date: string;
  count: number;
}

export interface SubmittedWeeklyStats {
  days: SubmittedDayCount[];
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Last 7 local calendar days (oldest → newest).
 * Count = SUBMITTED jobs by updatedAt day + external_submission_days for that day.
 */
export class GetSubmittedWeeklyStats {
  constructor(
    private readonly repository: IJobRepository,
    private readonly externalStore?: IExternalSubmissionStatsStore | undefined
  ) {}

  async execute(now: Date = new Date()): Promise<SubmittedWeeklyStats> {
    const today = startOfLocalDay(now);
    const windowStart = new Date(today);
    windowStart.setDate(windowStart.getDate() - 6);

    const days: SubmittedDayCount[] = [];
    const counts = new Map<string, number>();
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(windowStart);
      d.setDate(windowStart.getDate() + i);
      const key = localDayKey(d);
      counts.set(key, 0);
      days.push({ date: key, count: 0 });
    }

    const submitted = await this.repository.findByStatus(JobStatus.SUBMITTED);
    for (const job of submitted) {
      const key = localDayKey(job.updatedAt);
      if (!counts.has(key)) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    if (this.externalStore) {
      const fromDay = days[0]!.date;
      const toDay = days[6]!.date;
      const external = await this.externalStore.getCountsBetween(fromDay, toDay);
      for (const row of external) {
        if (!counts.has(row.day)) continue;
        counts.set(row.day, (counts.get(row.day) ?? 0) + row.count);
      }
    }

    for (const day of days) {
      day.count = counts.get(day.date) ?? 0;
    }

    return { days };
  }
}
