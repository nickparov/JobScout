import type { SubmittedDayCount } from '../../infrastructure/StatsRepository';

export interface WeeklyDaySummary {
  total: number;
  median: number;
  average: number;
  min: number;
  max: number;
}

/** Summary of the last-7-day application counts (client-side). */
export function weeklyDaySummary(days: SubmittedDayCount[]): WeeklyDaySummary {
  const counts = days.map((d) => d.count);
  if (counts.length === 0) {
    return { total: 0, median: 0, average: 0, min: 0, max: 0 };
  }

  const total = counts.reduce((sum, n) => sum + n, 0);
  const sorted = [...counts].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? sorted[mid]!
      : (sorted[mid - 1]! + sorted[mid]!) / 2;

  return {
    total,
    median,
    average: total / counts.length,
    min: sorted[0]!,
    max: sorted[sorted.length - 1]!,
  };
}
