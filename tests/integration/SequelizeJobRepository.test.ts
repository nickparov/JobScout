import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { JobSource } from '../../src/domain/enums/JobSource.js';
import { JobStatus } from '../../src/domain/enums/JobStatus.js';
import { openDatabase } from '../../src/infrastructure/persistence/sqlite/database.js';
import { openSequelize } from '../../src/infrastructure/persistence/sequelize/sequelize.js';
import { SequelizeJobRepository } from '../../src/infrastructure/persistence/sequelize/SequelizeJobRepository.js';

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
    openDatabase(path).close();

    const sequelize = await openSequelize(path);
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
});
