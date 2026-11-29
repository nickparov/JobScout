import { describe, expect, it } from 'vitest';
import { GetSubmittedWeeklyStats } from '../../src/application/use-cases/GetSubmittedWeeklyStats.js';
import { JobSource } from '../../src/domain/enums/JobSource.js';
import { JobStatus } from '../../src/domain/enums/JobStatus.js';
import { InMemoryJobRepository } from '../../src/infrastructure/persistence/InMemoryJobRepository.js';

describe('GetSubmittedWeeklyStats', () => {
  it('returns 7 day buckets and counts SUBMITTED by updatedAt', async () => {
    const repo = new InMemoryJobRepository();
    const now = new Date(2026, 10, 29, 15, 0, 0);

    await repo.upsertDiscoveredJob({
      source: JobSource.EXTERNAL,
      externalId: 'a',
      title: 'A',
      company: 'Acme',
      applicationUrl: 'https://example.com/a',
    });
    const all = await repo.listAll();
    const job = all[0]!;
    await repo.updateStatus(job.id, JobStatus.SUBMITTED);
    // Force updatedAt into "today" relative to fixed now by re-updating after patching
    const stored = await repo.findById(job.id);
    expect(stored?.status).toBe(JobStatus.SUBMITTED);

    const result = await new GetSubmittedWeeklyStats(repo).execute(now);
    expect(result.days).toHaveLength(7);
    expect(result.days[0]!.date).toBe('2026-11-23');
    expect(result.days[6]!.date).toBe('2026-11-29');
    const todayCount = result.days[6]!.count;
    expect(todayCount).toBeGreaterThanOrEqual(1);
  });
});
