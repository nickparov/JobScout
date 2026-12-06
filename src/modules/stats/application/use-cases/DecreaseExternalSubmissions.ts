import type { IExternalSubmissionStatsStore } from '../ports/IExternalSubmissionStatsStore.js';
import { localDayKey } from '../services/localDayKey.js';

export interface DecreaseExternalSubmissionsResult {
  day: string;
  count: number;
}

/** Decrement today's outside-app submission count (floored at 0). */
export class DecreaseExternalSubmissions {
  constructor(private readonly store: IExternalSubmissionStatsStore) {}

  async execute(
    amount: number,
    now: Date = new Date()
  ): Promise<DecreaseExternalSubmissionsResult> {
    if (!Number.isInteger(amount) || amount < 1 || amount > 500) {
      throw Object.assign(
        new Error('count must be an integer from 1 to 500'),
        { statusCode: 400 }
      );
    }
    return this.store.adjustDay(localDayKey(now), -amount);
  }
}
