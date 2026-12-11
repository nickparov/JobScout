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
  const [year, month, date] = parseDayKey(day);
  const utc = new Date(Date.UTC(year, month - 1, date));
  utc.setUTCDate(utc.getUTCDate() + deltaDays);
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}

/**
 * UTC instant for midnight at the start of a YYYY-MM-DD calendar day in
 * {@link STATS_TIMEZONE} (handles CST/CDT offsets).
 */
export function dayKeyStartUtc(
  day: string,
  timeZone: string = STATS_TIMEZONE
): Date {
  const [year, month, date] = parseDayKey(day);
  // Wall-clock midnight expressed as a UTC timestamp; subtract zone offset to get the real instant.
  const desiredLocalAsUtc = Date.UTC(year, month - 1, date, 0, 0, 0);
  let instant = desiredLocalAsUtc;
  for (let i = 0; i < 3; i += 1) {
    const offsetMs = timeZoneOffsetMs(new Date(instant), timeZone);
    instant = desiredLocalAsUtc - offsetMs;
  }
  return new Date(instant);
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

/** Local wall time of `date` in `timeZone`, minus the UTC instant (ms). */
function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);

  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') values[part.type] = part.value;
  }

  const asUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
    Number(values.second)
  );
  return asUtc - date.getTime();
}
