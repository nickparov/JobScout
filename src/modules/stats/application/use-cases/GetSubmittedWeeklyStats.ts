import { localDayKey } from '../services/localDayKey.js';
import type {
  GetSubmittedPeriodStats,
  SubmittedDayCount,
} from './GetSubmittedPeriodStats.js';

export type { SubmittedDayCount };

export interface SubmittedWeeklyStats {
  days: SubmittedDayCount[];
}

/** Last 7 Chicago calendar days ending today — thin alias over period stats. */
export class GetSubmittedWeeklyStats {
  constructor(private readonly periodStats: GetSubmittedPeriodStats) {}

  async execute(now: Date = new Date()): Promise<SubmittedWeeklyStats> {
    const result = await this.periodStats.execute(
      { grain: 'week', anchor: localDayKey(now) },
      now
    );
    return { days: result.days };
  }
}
