import { describe, expect, it } from 'vitest';
import { resolveSubmittedPeriod } from '../../../../src/modules/stats/application/services/resolveSubmittedPeriod.js';

describe('resolveSubmittedPeriod', () => {
  it('resolves a single day', () => {
    expect(resolveSubmittedPeriod('day', '2026-11-29')).toEqual({
      fromDay: '2026-11-29',
      toDay: '2026-11-29',
      days: ['2026-11-29'],
    });
  });

  it('resolves a rolling week ending on the anchor', () => {
    const result = resolveSubmittedPeriod('week', '2026-11-29');
    expect(result.fromDay).toBe('2026-11-23');
    expect(result.toDay).toBe('2026-11-29');
    expect(result.days).toHaveLength(7);
    expect(result.days[0]).toBe('2026-11-23');
    expect(result.days[6]).toBe('2026-11-29');
  });

  it('resolves a full calendar month containing the anchor', () => {
    const result = resolveSubmittedPeriod('month', '2026-11-15');
    expect(result.fromDay).toBe('2026-11-01');
    expect(result.toDay).toBe('2026-11-30');
    expect(result.days).toHaveLength(30);
    expect(result.days[0]).toBe('2026-11-01');
    expect(result.days[29]).toBe('2026-11-30');
  });

  it('handles February in a leap year', () => {
    const result = resolveSubmittedPeriod('month', '2024-02-10');
    expect(result.fromDay).toBe('2024-02-01');
    expect(result.toDay).toBe('2024-02-29');
    expect(result.days).toHaveLength(29);
  });

  it('rejects an invalid day key', () => {
    expect(() => resolveSubmittedPeriod('day', '2026-13-01')).toThrow(
      /Invalid day key/
    );
  });
});
