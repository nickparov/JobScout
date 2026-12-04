import { describe, expect, it } from 'vitest';
import {
  localDayKey,
  shiftDayKey,
  STATS_TIMEZONE,
} from '../../../../src/modules/stats/application/services/localDayKey.js';

describe('localDayKey', () => {
  it('pins to America/Chicago, not UTC calendar day', () => {
    expect(STATS_TIMEZONE).toBe('America/Chicago');
    // 2026-12-04 04:15 UTC = 2026-12-03 22:15 CST
    const eveningCentral = new Date('2026-12-04T04:15:00.000Z');
    expect(localDayKey(eveningCentral)).toBe('2026-12-03');
  });

  it('keeps late afternoon UTC on the same Chicago day when still before midnight Central', () => {
    // 2026-12-03 22:00 UTC = 2026-12-03 16:00 CST
    expect(localDayKey(new Date('2026-12-03T22:00:00.000Z'))).toBe('2026-12-03');
  });
});

describe('shiftDayKey', () => {
  it('shifts YYYY-MM-DD by whole days', () => {
    expect(shiftDayKey('2026-11-29', -6)).toBe('2026-11-23');
    expect(shiftDayKey('2026-03-01', -1)).toBe('2026-02-28');
  });
});
