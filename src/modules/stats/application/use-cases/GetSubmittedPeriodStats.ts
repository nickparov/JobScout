import type { IExternalSubmissionStatsStore } from '../ports/IExternalSubmissionStatsStore.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import {
  dayKeyStartUtc,
  localDayKey,
  shiftDayKey,
} from '../services/localDayKey.js';
import {
  resolveSubmittedPeriod,
  type StatsGrain,
} from '../services/resolveSubmittedPeriod.js';

export type { StatsGrain };

export interface SubmittedDayCount {
  date: string;
  /** SUBMITTED jobs for the day + outside-app external count. */
  count: number;
  /** Outside-app submissions logged for the day. */
  external: number;
}

export interface GetSubmittedPeriodStatsInput {
  grain: StatsGrain;
  /** Inclusive period anchor as YYYY-MM-DD (Chicago). */
  anchor: string;
}

export interface SubmittedPeriodStats {
  grain: StatsGrain;
  anchor: string;
  from: string;
  to: string;
  days: SubmittedDayCount[];
  /** Chicago calendar day for `now` (YYYY-MM-DD). */
  today: string;
  /** Outside-app count for Chicago today (independent of period). */
  externalToday: number;
}

/**
 * Submitted counts for a day / rolling week / calendar month window.
 * Board = SUBMITTED jobs by updatedAt day; plus external_submission_days.
 */
export class GetSubmittedPeriodStats {
  constructor(
    private readonly repository: IJobRepository,
    private readonly externalStore?: IExternalSubmissionStatsStore | undefined
  ) {}

  async execute(
    input: GetSubmittedPeriodStatsInput,
    now: Date = new Date()
  ): Promise<SubmittedPeriodStats> {
    const window = resolveSubmittedPeriod(input.grain, input.anchor);
    const days: SubmittedDayCount[] = window.days.map((date) => ({
      date,
      count: 0,
      external: 0,
    }));
    const boardCounts = new Map<string, number>();
    const externalCounts = new Map<string, number>();
    for (const day of days) {
      boardCounts.set(day.date, 0);
      externalCounts.set(day.date, 0);
    }

    const from = dayKeyStartUtc(window.fromDay);
    const toExclusive = dayKeyStartUtc(shiftDayKey(window.toDay, 1));
    const submitted = await this.repository.findSubmittedJobsBetween(
      from,
      toExclusive
    );
    for (const job of submitted) {
      const key = localDayKey(job.updatedAt);
      if (!boardCounts.has(key)) continue;
      boardCounts.set(key, (boardCounts.get(key) ?? 0) + 1);
    }

    const todayKey = localDayKey(now);
    let externalToday = 0;

    if (this.externalStore) {
      const external = await this.externalStore.getCountsBetween(
        window.fromDay,
        window.toDay
      );
      for (const row of external) {
        if (!externalCounts.has(row.day)) continue;
        externalCounts.set(row.day, row.count);
      }

      if (todayKey >= window.fromDay && todayKey <= window.toDay) {
        externalToday = externalCounts.get(todayKey) ?? 0;
      } else {
        const todayRows = await this.externalStore.getCountsBetween(
          todayKey,
          todayKey
        );
        externalToday = todayRows[0]?.count ?? 0;
      }
    }

    for (const day of days) {
      const board = boardCounts.get(day.date) ?? 0;
      const external = externalCounts.get(day.date) ?? 0;
      day.external = external;
      day.count = board + external;
    }

    return {
      grain: input.grain,
      anchor: input.anchor,
      from: window.fromDay,
      to: window.toDay,
      days,
      today: todayKey,
      externalToday,
    };
  }
}
