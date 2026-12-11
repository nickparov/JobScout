import { describe, expect, it } from 'vitest';
import { GetSubmittedPeriodStats } from '../../../../src/modules/stats/application/use-cases/GetSubmittedPeriodStats.js';
import { GetSubmittedWeeklyStats } from '../../../../src/modules/stats/application/use-cases/GetSubmittedWeeklyStats.js';
import { localDayKey } from '../../../../src/modules/stats/application/services/localDayKey.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import { InMemoryExternalSubmissionStatsStore } from '../../../../src/modules/stats/infrastructure/persistence/InMemoryExternalSubmissionStatsStore.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';

describe('GetSubmittedPeriodStats', () => {
  it('returns empty day buckets for a rolling week', async () => {
    const now = new Date('2026-11-29T21:00:00.000Z');
    const result = await new GetSubmittedPeriodStats(
      new InMemoryJobRepository()
    ).execute({ grain: 'week', anchor: '2026-11-29' }, now);
    expect(result.grain).toBe('week');
    expect(result.anchor).toBe('2026-11-29');
    expect(result.from).toBe('2026-11-23');
    expect(result.to).toBe('2026-11-29');
    expect(result.days).toHaveLength(7);
    expect(result.days.every((d) => d.count === 0 && d.external === 0)).toBe(
      true
    );
    expect(result.today).toBe('2026-11-29');
    expect(result.externalToday).toBe(0);
  });

  it('returns a single day bucket', async () => {
    const result = await new GetSubmittedPeriodStats(
      new InMemoryJobRepository()
    ).execute({ grain: 'day', anchor: '2026-11-28' });
    expect(result.days).toEqual([
      { date: '2026-11-28', count: 0, external: 0 },
    ]);
  });

  it('returns all days in a calendar month', async () => {
    const result = await new GetSubmittedPeriodStats(
      new InMemoryJobRepository()
    ).execute({ grain: 'month', anchor: '2026-11-15' });
    expect(result.from).toBe('2026-11-01');
    expect(result.to).toBe('2026-11-30');
    expect(result.days).toHaveLength(30);
  });

  it('merges SUBMITTED jobs and external day counts', async () => {
    const repo = new InMemoryJobRepository();
    const external = new InMemoryExternalSubmissionStatsStore();
    const now = new Date();
    const todayKey = localDayKey(now);

    await repo.upsertDiscoveredJob({
      source: JobSource.EXTERNAL,
      externalId: 'a',
      title: 'A',
      company: 'Acme',
      applicationUrl: 'https://example.com/a',
    });
    const job = (await repo.listAll())[0]!;
    await repo.updateStatus(job.id, JobStatus.SUBMITTED);
    await external.adjustDay(todayKey, 15);

    const result = await new GetSubmittedPeriodStats(repo, external).execute(
      { grain: 'week', anchor: todayKey },
      now
    );
    const today = result.days.find((d) => d.date === todayKey);
    expect(today?.count).toBe(16);
    expect(today?.external).toBe(15);
    expect(result.externalToday).toBe(15);
  });

  it('reports externalToday even when period excludes today', async () => {
    const repo = new InMemoryJobRepository();
    const external = new InMemoryExternalSubmissionStatsStore();
    const now = new Date('2026-11-29T18:00:00.000Z');
    await external.adjustDay('2026-11-29', 7);

    const result = await new GetSubmittedPeriodStats(repo, external).execute(
      { grain: 'week', anchor: '2026-11-20' },
      now
    );
    expect(result.to).toBe('2026-11-20');
    expect(result.externalToday).toBe(7);
  });

  it('excludes SUBMITTED jobs updated outside the window', async () => {
    const repo = new InMemoryJobRepository();
    const now = new Date('2026-11-29T18:00:00.000Z');

    await repo.upsertDiscoveredJob({
      source: JobSource.EXTERNAL,
      externalId: 'old',
      title: 'Old',
      company: 'Acme',
      applicationUrl: 'https://example.com/old',
    });
    await repo.upsertDiscoveredJob({
      source: JobSource.EXTERNAL,
      externalId: 'fresh',
      title: 'Fresh',
      company: 'Acme',
      applicationUrl: 'https://example.com/fresh',
    });

    const jobs = await repo.listAll();
    const oldJob = jobs.find((j) => j.externalId === 'old')!;
    const freshJob = jobs.find((j) => j.externalId === 'fresh')!;
    await repo.updateStatus(oldJob.id, JobStatus.SUBMITTED);
    await repo.updateStatus(freshJob.id, JobStatus.SUBMITTED);

    (await repo.findById(oldJob.id))!.updatedAt = new Date(
      '2026-11-20T12:00:00.000Z'
    );
    (await repo.findById(freshJob.id))!.updatedAt = new Date(
      '2026-11-28T18:00:00.000Z'
    );

    const result = await new GetSubmittedPeriodStats(repo).execute(
      { grain: 'week', anchor: '2026-11-29' },
      now
    );
    const totalBoard = result.days.reduce(
      (sum, day) => sum + (day.count - day.external),
      0
    );
    expect(totalBoard).toBe(1);
    expect(result.days.find((d) => d.date === '2026-11-28')?.count).toBe(1);
  });
});

describe('GetSubmittedWeeklyStats', () => {
  it('delegates to a week period ending today', async () => {
    const now = new Date('2026-11-29T21:00:00.000Z');
    const period = new GetSubmittedPeriodStats(new InMemoryJobRepository());
    const result = await new GetSubmittedWeeklyStats(period).execute(now);
    expect(result.days).toHaveLength(7);
    expect(result.days[0]!.date).toBe('2026-11-23');
    expect(result.days[6]!.date).toBe('2026-11-29');
  });
});
