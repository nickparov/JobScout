import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { JobSource } from '../../src/domain/enums/JobSource.js';
import { JobStatus } from '../../src/domain/enums/JobStatus.js';
import { openDatabase } from '../../src/infrastructure/persistence/sqlite/database.js';
import { SQLiteJobRepository } from '../../src/infrastructure/persistence/sqlite/SQLiteJobRepository.js';

describe('SQLiteJobRepository', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('upserts, preserves status, and reports stats', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-'));
    dirs.push(dir);
    const db = openDatabase(join(dir, 'jobs.db'));
    const repo = new SQLiteJobRepository(db);

    const first = await repo.upsertDiscoveredJob({
      source: JobSource.SIMPLIFY,
      externalId: 'ext-1',
      title: 'Frontend Engineer',
      company: 'Acme',
      location: 'Chicago, IL',
      workplaceType: 'HYBRID',
      applicationUrl: 'https://example.com/apply/1',
    });
    expect(first.inserted).toBe(true);
    expect(first.job.status).toBe(JobStatus.PENDING);

    await repo.updateStatus(first.job.id, JobStatus.IN_PROGRESS);

    const second = await repo.upsertDiscoveredJob({
      source: JobSource.SIMPLIFY,
      externalId: 'ext-1',
      title: 'Senior Frontend Engineer',
      company: 'Acme',
      location: 'Chicago, IL',
      workplaceType: 'HYBRID',
      applicationUrl: 'https://example.com/apply/1',
    });
    expect(second.inserted).toBe(false);
    expect(second.job.status).toBe(JobStatus.IN_PROGRESS);
    expect(second.job.title).toBe('Senior Frontend Engineer');

    const withoutUrl = await repo.upsertDiscoveredJob({
      source: JobSource.SIMPLIFY,
      externalId: 'ext-2',
      title: 'React Developer',
      company: 'Beta',
    });
    expect(withoutUrl.job.status).toBe(JobStatus.DISCOVERED);

    const stats = await repo.stats();
    expect(stats.total).toBe(2);
    expect(stats.withApplicationUrl).toBe(1);
    expect(stats.withoutApplicationUrl).toBe(1);

    const page = await repo.listPage({
      statuses: [JobStatus.PENDING, JobStatus.IN_PROGRESS],
      sortBy: 'status',
      sortDir: 'asc',
      limit: 50,
      offset: 0,
    });
    expect(page.total).toBe(1);
    expect(page.items[0]?.status).toBe(JobStatus.IN_PROGRESS);

    expect(await repo.deleteById(first.job.id)).toBe(true);
    expect(await repo.findById(first.job.id)).toBeNull();

    db.close();
  });
});
