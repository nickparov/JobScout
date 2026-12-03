import { describe, expect, it } from 'vitest';
import { sortByPostedAtDesc } from '../../../../../../src/modules/discovery/infrastructure/utils/sortJobs.js';

describe('sortByPostedAtDesc', () => {
  it('orders newest first and sinks undated items', () => {
    const items: Array<{ id: string; postedAt?: Date }> = [
      { id: 'a', postedAt: new Date('2026-01-01T00:00:00Z') },
      { id: 'c' },
      { id: 'b', postedAt: new Date('2026-11-01T00:00:00Z') },
    ];

    const sorted = sortByPostedAtDesc(items);
    expect(sorted.map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });

  it('does not mutate the input array', () => {
    const input = [
      { id: 'a', postedAt: new Date('2026-01-01T00:00:00Z') },
      { id: 'b', postedAt: new Date('2026-11-01T00:00:00Z') },
    ];
    const copy = [...input];
    sortByPostedAtDesc(input);
    expect(input).toEqual(copy);
  });
});
