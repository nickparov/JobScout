import { shiftDayKey } from './localDayKey.js';

export type StatsGrain = 'day' | 'week' | 'month';

export interface SubmittedPeriodWindow {
  fromDay: string;
  toDay: string;
  /** Inclusive day keys oldest → newest. */
  days: string[];
}

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function assertDayKey(day: string): void {
  if (!DAY_KEY_RE.test(day)) {
    throw new Error(`Invalid day key: ${day}`);
  }
  // Reject impossible calendar values via Date round-trip.
  const [year, month, date] = day.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  const utc = new Date(Date.UTC(year, month - 1, date));
  const normalized = `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
  if (normalized !== day) {
    throw new Error(`Invalid day key: ${day}`);
  }
}

function enumerateDays(fromDay: string, toDay: string): string[] {
  const days: string[] = [];
  let cursor = fromDay;
  while (cursor <= toDay) {
    days.push(cursor);
    cursor = shiftDayKey(cursor, 1);
  }
  return days;
}

/** Resolve inclusive Chicago day keys for a stats grain ending/anchored on `anchor`. */
export function resolveSubmittedPeriod(
  grain: StatsGrain,
  anchor: string
): SubmittedPeriodWindow {
  assertDayKey(anchor);

  if (grain === 'day') {
    return { fromDay: anchor, toDay: anchor, days: [anchor] };
  }

  if (grain === 'week') {
    const fromDay = shiftDayKey(anchor, -6);
    return {
      fromDay,
      toDay: anchor,
      days: enumerateDays(fromDay, anchor),
    };
  }

  const [year, month] = anchor.split('-').map(Number) as [number, number];
  const fromDay = `${year}-${pad(month)}-01`;
  const nextMonthFirst =
    month === 12
      ? `${year + 1}-01-01`
      : `${year}-${pad(month + 1)}-01`;
  const toDay = shiftDayKey(nextMonthFirst, -1);
  return {
    fromDay,
    toDay,
    days: enumerateDays(fromDay, toDay),
  };
}
