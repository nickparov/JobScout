import type {
  ExternalDayCount,
  IExternalSubmissionStatsStore,
} from '../../application/ports/IExternalSubmissionStatsStore.js';

export class InMemoryExternalSubmissionStatsStore
  implements IExternalSubmissionStatsStore
{
  private readonly counts = new Map<string, number>();

  async adjustDay(day: string, amount: number): Promise<ExternalDayCount> {
    if (!Number.isInteger(amount) || amount === 0) {
      throw new Error('amount must be a non-zero integer');
    }
    const previous = this.counts.get(day) ?? 0;
    const next = Math.max(0, previous + amount);
    if (next === 0 && !this.counts.has(day) && amount < 0) {
      return { day, count: 0 };
    }
    this.counts.set(day, next);
    return { day, count: next };
  }

  async getCountsBetween(
    fromDay: string,
    toDay: string
  ): Promise<ExternalDayCount[]> {
    const result: ExternalDayCount[] = [];
    for (const [day, count] of this.counts) {
      if (day >= fromDay && day <= toDay) {
        result.push({ day, count });
      }
    }
    result.sort((a, b) => a.day.localeCompare(b.day));
    return result;
  }
}
