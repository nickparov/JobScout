import type { IExternalSubmissionStatsStore } from '../ports/IExternalSubmissionStatsStore.js';
import { localDayKey } from '../services/localDayKey.js';

export interface AddExternalSubmissionsResult {
  day: string;
  count: number;
}

/** Increment today's outside-app submission count. */
export class AddExternalSubmissions {
  constructor(private readonly store: IExternalSubmissionStatsStore) {}

  async execute(
    amount: number,
    now: Date = new Date()
  ): Promise<AddExternalSubmissionsResult> {
    if (!Number.isInteger(amount) || amount < 1 || amount > 500) {
      throw Object.assign(
        new Error('count must be an integer from 1 to 500'),
        { statusCode: 400 }
      );
    }
    return this.store.adjustDay(localDayKey(now), amount);
  }
}
