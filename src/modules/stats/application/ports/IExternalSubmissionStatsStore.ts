export interface ExternalDayCount {
  day: string;
  count: number;
}

/** Per-calendar-day counts of applications submitted outside JobScout. */
export interface IExternalSubmissionStatsStore {
  /**
   * Apply a signed `amount` to `day` (YYYY-MM-DD).
   * Result is floored at 0. Creates the row when increasing a missing day;
   * decreasing a missing day returns `{ count: 0 }`.
   */
  adjustDay(day: string, amount: number): Promise<ExternalDayCount>;

  /** Counts for days in `[fromDay, toDay]` inclusive (YYYY-MM-DD). Missing days omitted. */
  getCountsBetween(fromDay: string, toDay: string): Promise<ExternalDayCount[]>;
}
