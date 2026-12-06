import { describe, expect, it } from 'vitest';
import { AddExternalSubmissions } from '../../../../src/modules/stats/application/use-cases/AddExternalSubmissions.js';
import { DecreaseExternalSubmissions } from '../../../../src/modules/stats/application/use-cases/DecreaseExternalSubmissions.js';
import { InMemoryExternalSubmissionStatsStore } from '../../../../src/modules/stats/infrastructure/persistence/InMemoryExternalSubmissionStatsStore.js';

describe('AddExternalSubmissions', () => {
  it("creates and increments today's external day count", async () => {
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

describe('DecreaseExternalSubmissions', () => {
  it("decrements today's external day count and floors at 0", async () => {
    const store = new InMemoryExternalSubmissionStatsStore();
    const add = new AddExternalSubmissions(store);
    const decrease = new DecreaseExternalSubmissions(store);
    const now = new Date('2026-12-01T20:00:00.000Z');

    await add.execute(10, now);
    expect(await decrease.execute(3, now)).toEqual({
      day: '2026-12-01',
      count: 7,
    });
    expect(await decrease.execute(20, now)).toEqual({
      day: '2026-12-01',
      count: 0,
    });
  });

  it('returns 0 when decreasing a day with no prior external count', async () => {
    const decrease = new DecreaseExternalSubmissions(
      new InMemoryExternalSubmissionStatsStore()
    );
    const now = new Date('2026-12-01T20:00:00.000Z');
    expect(await decrease.execute(5, now)).toEqual({
      day: '2026-12-01',
      count: 0,
    });
  });

  it('rejects invalid counts', async () => {
    const useCase = new DecreaseExternalSubmissions(
      new InMemoryExternalSubmissionStatsStore()
    );
    await expect(useCase.execute(0)).rejects.toThrow(/1 to 500/);
    await expect(useCase.execute(501)).rejects.toThrow(/1 to 500/);
  });
});
