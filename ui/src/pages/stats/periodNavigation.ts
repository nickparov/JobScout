export type StatsGrain = 'day' | 'week' | 'month';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function parseDayKey(day: string): [number, number, number] {
  const [year, month, date] = day.split('-').map(Number);
  if (
    year === undefined ||
    month === undefined ||
    date === undefined ||
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(date)
  ) {
    throw new Error(`Invalid day key: ${day}`);
  }
  return [year, month, date];
}

export function shiftDayKey(day: string, deltaDays: number): string {
  const [year, month, date] = parseDayKey(day);
  const utc = new Date(Date.UTC(year, month - 1, date));
  utc.setUTCDate(utc.getUTCDate() + deltaDays);
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}

/** Last calendar day of the month that contains `day`. */
export function endOfMonthDayKey(day: string): string {
  const [year, month] = parseDayKey(day);
  const nextMonthFirst =
    month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
  return shiftDayKey(nextMonthFirst, -1);
}

/**
 * Move the period anchor for Prev/Next.
 * Month jumps whole calendar months; anchor becomes month-end, or `todayKey`
 * when that month is the current one.
 */
export function shiftPeriodAnchor(
  grain: StatsGrain,
  anchor: string,
  direction: -1 | 1,
  todayKey: string
): string {
  if (grain === 'day') {
    return shiftDayKey(anchor, direction);
  }
  if (grain === 'week') {
    return shiftDayKey(anchor, direction * 7);
  }

  const [year, month] = parseDayKey(anchor);
  const nextMonth = month + direction;
  const targetYear = year + Math.floor((nextMonth - 1) / 12);
  const targetMonth = ((nextMonth - 1) % 12 + 12) % 12 + 1;
  const midMonth = `${targetYear}-${pad(targetMonth)}-15`;
  const monthEnd = endOfMonthDayKey(midMonth);
  const [todayYear, todayMonth] = parseDayKey(todayKey);
  if (targetYear === todayYear && targetMonth === todayMonth) {
    return todayKey;
  }
  return monthEnd;
}

export function formatPeriodLabel(from: string, to: string): string {
  if (from === to) return from;
  return `${from} → ${to}`;
}
