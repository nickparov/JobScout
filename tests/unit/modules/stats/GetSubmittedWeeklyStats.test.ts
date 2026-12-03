import { describe, expect, it } from 'vitest';
import { GetSubmittedWeeklyStats } from '../../../../src/modules/stats/application/use-cases/GetSubmittedWeeklyStats.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import { InMemoryExternalSubmissionStatsStore } from '../../../../src/modules/stats/infrastructure/persistence/InMemoryExternalSubmissionStatsStore.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';

describe('GetSubmittedWeeklyStats', () => {
  it('returns 7 empty day buckets when nothing submitted', async () => {
    const now = new Date(2026, 10, 29, 15, 0, 0);
    const result = await new GetSubmittedWeeklyStats(
      new InMemoryJobRepository()
    ).execute(now);
    expect(result.days).toHaveLength(7);
    expect(result.days[0]!.date).toBe('2026-11-23');
    expect(result.days[6]!.date).toBe('2026-11-29');
    expect(result.days.every((d) => d.count === 0)).toBe(true);
  });

  it('merges SUBMITTED jobs and external day counts', async () => {
    const repo = new InMemoryJobRepository();
    const external = new InMemoryExternalSubmissionStatsStore();
    // Use "today" as real local day so updateStatus's updatedAt lands in-window.
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    await repo.upsertDiscoveredJob({
      source: JobSource.EXTERNAL,
      externalId: 'a',
      title: 'A',
      company: 'Acme',
      applicationUrl: 'https://example.com/a',
    });
    const job = (await repo.listAll())[0]!;
    await repo.updateStatus(job.id, JobStatus.SUBMITTED);
    await external.addToDay(todayKey, 15);

    const result = await new GetSubmittedWeeklyStats(repo, external).execute(
      now
    );
    const today = result.days.find((d) => d.date === todayKey);
    expect(today?.count).toBe(16);
  });

  it('adds external-only days without jobs', async () => {
    const repo = new InMemoryJobRepository();
    const external = new InMemoryExternalSubmissionStatsStore();
    const now = new Date(2026, 10, 29, 12, 0, 0);

    await external.addToDay('2026-11-28', 4);
    await external.addToDay('2026-11-29', 2);

    const result = await new GetSubmittedWeeklyStats(repo, external).execute(
      now
    );
    expect(result.days.find((d) => d.date === '2026-11-28')?.count).toBe(4);
    expect(result.days.find((d) => d.date === '2026-11-29')?.count).toBe(2);
    expect(result.days.find((d) => d.date === '2026-11-27')?.count).toBe(0);
  });
});
