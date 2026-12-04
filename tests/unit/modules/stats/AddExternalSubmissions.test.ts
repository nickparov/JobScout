import { describe, expect, it } from 'vitest';
import { AddExternalSubmissions } from '../../../../src/modules/stats/application/use-cases/AddExternalSubmissions.js';
import { InMemoryExternalSubmissionStatsStore } from '../../../../src/modules/stats/infrastructure/persistence/InMemoryExternalSubmissionStatsStore.js';

describe('AddExternalSubmissions', () => {
  it('creates and increments today\'s external day count', async () => {
    const store = new InMemoryExternalSubmissionStatsStore();
    const useCase = new AddExternalSubmissions(store);
    // Afternoon America/Chicago on 2026-12-01
    const now = new Date('2026-12-01T20:00:00.000Z');

    const first = await useCase.execute(15, now);
    expect(first).toEqual({ day: '2026-12-01', count: 15 });

    const second = await useCase.execute(3, now);
    expect(second).toEqual({ day: '2026-12-01', count: 18 });
  });

  it('rejects invalid counts', async () => {
    const useCase = new AddExternalSubmissions(
      new InMemoryExternalSubmissionStatsStore()
    );
    await expect(useCase.execute(0)).rejects.toThrow(/1 to 500/);
    await expect(useCase.execute(501)).rejects.toThrow(/1 to 500/);
  });
});
