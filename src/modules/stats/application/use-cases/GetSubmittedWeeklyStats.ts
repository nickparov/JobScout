import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import type { IExternalSubmissionStatsStore } from '../ports/IExternalSubmissionStatsStore.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import { localDayKey, shiftDayKey } from '../services/localDayKey.js';

export interface SubmittedDayCount {
  date: string;
  /** SUBMITTED jobs for the day + outside-app external count. */
  count: number;
  /** Outside-app submissions logged for the day. */
  external: number;
}

export interface SubmittedWeeklyStats {
  days: SubmittedDayCount[];
}

/**
 * Last 7 calendar days in America/Chicago (oldest → newest).
 * Count = SUBMITTED jobs by updatedAt day + external_submission_days for that day.
 */
export class GetSubmittedWeeklyStats {
  constructor(
    private readonly repository: IJobRepository,
    private readonly externalStore?: IExternalSubmissionStatsStore | undefined
  ) {}

  async execute(now: Date = new Date()): Promise<SubmittedWeeklyStats> {
    const todayKey = localDayKey(now);
    const days: SubmittedDayCount[] = [];
    const boardCounts = new Map<string, number>();
    const externalCounts = new Map<string, number>();

    for (let i = 6; i >= 0; i -= 1) {
      const key = shiftDayKey(todayKey, -i);
      boardCounts.set(key, 0);
      externalCounts.set(key, 0);
      days.push({ date: key, count: 0, external: 0 });
    }

    const submitted = await this.repository.findByStatus(JobStatus.SUBMITTED);
    for (const job of submitted) {
      const key = localDayKey(job.updatedAt);
      if (!boardCounts.has(key)) continue;
      boardCounts.set(key, (boardCounts.get(key) ?? 0) + 1);
    }

    if (this.externalStore) {
      const fromDay = days[0]!.date;
      const toDay = days[6]!.date;
      const external = await this.externalStore.getCountsBetween(fromDay, toDay);
      for (const row of external) {
        if (!externalCounts.has(row.day)) continue;
        externalCounts.set(row.day, row.count);
      }
    }

    for (const day of days) {
      const board = boardCounts.get(day.date) ?? 0;
      const external = externalCounts.get(day.date) ?? 0;
      day.external = external;
      day.count = board + external;
    }

    return { days };
  }
}
