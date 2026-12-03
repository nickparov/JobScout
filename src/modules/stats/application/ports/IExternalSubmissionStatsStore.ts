export interface ExternalDayCount {
  day: string;
  count: number;
}

/** Per-calendar-day counts of applications submitted outside JobScout. */
export interface IExternalSubmissionStatsStore {
  /** Add `amount` to `day` (YYYY-MM-DD); creates the row if missing. Returns new total. */
  addToDay(day: string, amount: number): Promise<ExternalDayCount>;

  /** Counts for days in `[fromDay, toDay]` inclusive (YYYY-MM-DD). Missing days omitted. */
  getCountsBetween(fromDay: string, toDay: string): Promise<ExternalDayCount[]>;
}
