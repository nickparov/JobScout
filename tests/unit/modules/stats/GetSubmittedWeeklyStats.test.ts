import { describe, expect, it } from 'vitest';
import { GetSubmittedPeriodStats } from '../../../../src/modules/stats/application/use-cases/GetSubmittedPeriodStats.js';
import { GetSubmittedWeeklyStats } from '../../../../src/modules/stats/application/use-cases/GetSubmittedWeeklyStats.js';
import { localDayKey } from '../../../../src/modules/stats/application/services/localDayKey.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import { InMemoryExternalSubmissionStatsStore } from '../../../../src/modules/stats/infrastructure/persistence/InMemoryExternalSubmissionStatsStore.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';

function weekly(repo = new InMemoryJobRepository(), external?: InMemoryExternalSubmissionStatsStore) {
  return new GetSubmittedWeeklyStats(
    new GetSubmittedPeriodStats(repo, external)
  );
}

describe('GetSubmittedWeeklyStats', () => {
  it('returns 7 empty day buckets when nothing submitted', async () => {
    // Fixed instant: afternoon America/Chicago on 2026-11-29
    const now = new Date('2026-11-29T21:00:00.000Z');
    const result = await weekly().execute(now);
    expect(result.days).toHaveLength(7);
    expect(result.days[0]!.date).toBe('2026-11-23');
    expect(result.days[6]!.date).toBe('2026-11-29');
    expect(result.days.every((d) => d.count === 0 && d.external === 0)).toBe(
      true
    );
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

    const result = await weekly(repo, external).execute(now);
    const today = result.days.find((d) => d.date === todayKey);
    expect(today?.count).toBe(16);
    expect(today?.external).toBe(15);
  });

  it('adds external-only days without jobs', async () => {
    const repo = new InMemoryJobRepository();
    const external = new InMemoryExternalSubmissionStatsStore();
    const now = new Date('2026-11-29T18:00:00.000Z');

    await external.adjustDay('2026-11-28', 4);
    await external.adjustDay('2026-11-29', 2);

    const result = await weekly(repo, external).execute(now);
    expect(result.days.find((d) => d.date === '2026-11-28')).toEqual({
      date: '2026-11-28',
      count: 4,
      external: 4,
    });
    expect(result.days.find((d) => d.date === '2026-11-29')).toEqual({
      date: '2026-11-29',
      count: 2,
      external: 2,
    });
    expect(result.days.find((d) => d.date === '2026-11-27')).toEqual({
      date: '2026-11-27',
      count: 0,
      external: 0,
    });
  });

  it('excludes SUBMITTED jobs updated outside the 7-day window', async () => {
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

    // InMemory returns live map refs; backdate the old submission past the window.
    (await repo.findById(oldJob.id))!.updatedAt = new Date(
      '2026-11-20T12:00:00.000Z'
    );
    (await repo.findById(freshJob.id))!.updatedAt = new Date(
      '2026-11-28T18:00:00.000Z'
    );

    const result = await weekly(repo).execute(now);
    const totalBoard = result.days.reduce(
      (sum, day) => sum + (day.count - day.external),
      0
    );
    expect(totalBoard).toBe(1);
    expect(result.days.find((d) => d.date === '2026-11-28')?.count).toBe(1);
  });
});
