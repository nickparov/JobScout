import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { JobSource } from '../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../src/platform/job-kernel/domain/enums/JobStatus.js';
import { initSequelizeModels } from '../../src/initSequelizeModels.js';
import { openSequelize } from '../../src/platform/persistence/sequelize.js';
import { JobModel } from '../../src/modules/jobs/infrastructure/persistence/JobModel.js';
import { SequelizeJobRepository } from '../../src/modules/jobs/infrastructure/persistence/SequelizeJobRepository.js';

describe('SequelizeJobRepository', () => {
  const dirs: string[] = [];
  const sequelizes: Awaited<ReturnType<typeof openSequelize>>[] = [];

  afterEach(async () => {
    for (const s of sequelizes.splice(0)) {
      await s.close();
    }
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('lists pages, updates status, and deletes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-seq-'));
    dirs.push(dir);
    const path = join(dir, 'jobs.db');

    const sequelize = await openSequelize(path, { initModels: initSequelizeModels });
    sequelizes.push(sequelize);
    const repo = new SequelizeJobRepository();

    for (let i = 0; i < 3; i += 1) {
      await repo.upsertDiscoveredJob({
        source: JobSource.ASHBY,
        externalId: `e-${i}`,
        title: `T${i}`,
        company: `C${i}`,
        applicationUrl: `https://example.com/${i}`,
      });
    }

    const page = await repo.listPage({
      statuses: [JobStatus.PENDING, JobStatus.SUBMITTED],
      sortBy: 'status',
      sortDir: 'asc',
      limit: 50,
      offset: 0,
    });
    expect(page.total).toBe(3);
    expect(page.items).toHaveLength(3);

    const first = page.items[0];
    if (!first) throw new Error('expected item');
    await repo.updateStatus(first.id, JobStatus.SUBMITTED);
    const updated = await repo.findById(first.id);
    expect(updated?.status).toBe(JobStatus.SUBMITTED);

    expect(await repo.deleteById(first.id)).toBe(true);
    expect(await repo.findById(first.id)).toBeNull();
  });

  it('upserts, preserves status, and reports stats', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-seq-upsert-'));
    dirs.push(dir);
    const sequelize = await openSequelize(join(dir, 'jobs.db'), {
      initModels: initSequelizeModels,
    });
    sequelizes.push(sequelize);
    const repo = new SequelizeJobRepository();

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
  });

  it('findSubmittedJobsBetween filters SUBMITTED by updated_at ISO range', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-seq-submitted-range-'));
    dirs.push(dir);
    const sequelize = await openSequelize(join(dir, 'jobs.db'), {
      initModels: initSequelizeModels,
    });
    sequelizes.push(sequelize);
    const repo = new SequelizeJobRepository();

    const inRange = await repo.upsertDiscoveredJob({
      source: JobSource.EXTERNAL,
      externalId: 'in-range',
      title: 'In Range',
      company: 'Acme',
      applicationUrl: 'https://example.com/in-range',
    });
    const outOfRange = await repo.upsertDiscoveredJob({
      source: JobSource.EXTERNAL,
      externalId: 'out-of-range',
      title: 'Out Of Range',
      company: 'Acme',
      applicationUrl: 'https://example.com/out-of-range',
    });

    await repo.updateStatus(inRange.job.id, JobStatus.SUBMITTED);
    await repo.updateStatus(outOfRange.job.id, JobStatus.SUBMITTED);

    await JobModel.update(
      { updated_at: '2026-11-28T18:00:00.000Z' },
      { where: { id: inRange.job.id } }
    );
    await JobModel.update(
      { updated_at: '2026-11-20T12:00:00.000Z' },
      { where: { id: outOfRange.job.id } }
    );

    const found = await repo.findSubmittedJobsBetween(
      new Date('2026-11-23T06:00:00.000Z'),
      new Date('2026-11-30T06:00:00.000Z')
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.id).toBe(inRange.job.id);
  });
});
