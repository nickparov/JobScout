/** Fixed zone for weekly / external submission day buckets (not container local). */
export const STATS_TIMEZONE = 'America/Chicago';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Calendar day in {@link STATS_TIMEZONE} as YYYY-MM-DD. */
export function localDayKey(
  date: Date,
  timeZone: string = STATS_TIMEZONE
): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Shift a YYYY-MM-DD calendar key by whole days (timezone-agnostic arithmetic). */
export function shiftDayKey(day: string, deltaDays: number): string {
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
  const utc = new Date(Date.UTC(year, month - 1, date));
  utc.setUTCDate(utc.getUTCDate() + deltaDays);
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}
