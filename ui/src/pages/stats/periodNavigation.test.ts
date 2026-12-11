import { describe, expect, it } from 'vitest';
import {
  formatPeriodLabel,
  shiftDayKey,
  shiftPeriodAnchor,
} from './periodNavigation';

describe('shiftPeriodAnchor', () => {
  it('shifts day by one', () => {
    expect(shiftPeriodAnchor('day', '2026-11-29', -1, '2026-11-29')).toBe(
      '2026-11-28'
    );
  });

  it('shifts week by seven', () => {
    expect(shiftPeriodAnchor('week', '2026-11-29', -1, '2026-11-29')).toBe(
      '2026-11-22'
    );
  });

  it('jumps to previous month end', () => {
    expect(shiftPeriodAnchor('month', '2026-11-15', -1, '2026-11-29')).toBe(
      '2026-10-31'
    );
  });

  it('lands on today when entering the current month', () => {
    expect(shiftPeriodAnchor('month', '2026-10-31', 1, '2026-11-15')).toBe(
      '2026-11-15'
    );
  });
});

describe('shiftDayKey / formatPeriodLabel', () => {
  it('formats single and range labels', () => {
    expect(formatPeriodLabel('2026-11-29', '2026-11-29')).toBe('2026-11-29');
    expect(formatPeriodLabel('2026-11-23', '2026-11-29')).toBe(
      '2026-11-23 → 2026-11-29'
    );
  });

  it('shifts across month boundaries', () => {
    expect(shiftDayKey('2026-03-01', -1)).toBe('2026-02-28');
  });
});
