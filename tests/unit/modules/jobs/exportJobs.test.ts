import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import {
  exportJobsToDocs,
  formatExportTimestamp,
} from '../../../../src/modules/jobs/presentation/cli/exportJobs.js';

describe('exportJobs', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('formats timestamp as month-day-year-time', () => {
    const stamp = formatExportTimestamp(new Date('2026-11-28T15:04:09'));
    expect(stamp).toBe('11-28-2026-150409');
  });

  it('exports today scope with byDay payload', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-export-'));
    dirs.push(dir);
    const now = new Date(2026, 10, 28, 15, 4, 9);

    const path = exportJobsToDocs(
      [
        {
          id: '1',
          source: JobSource.SIMPLIFY,
          title: 'Frontend Engineer',
          company: 'Acme',
          status: JobStatus.DISCOVERED,
          discoveredAt: now,
          updatedAt: now,
          sourceUrl: 'https://simplify.jobs/p/1',
        },
      ],
      { scope: 'today', exportDir: dir, now }
    );

    expect(path).toBe(join(dir, 'jobs-11-28-2026-150409.json'));
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as {
      scope: string;
      day: string;
      count: number;
      byDay: Array<{ date: string; count: number; jobs: Array<{ title: string }> }>;
      jobs?: unknown;
    };
    expect(parsed.scope).toBe('today');
    expect(parsed.day).toBe('2026-11-28');
    expect(parsed.count).toBe(1);
    expect(parsed.jobs).toBeUndefined();
    expect(parsed.byDay).toHaveLength(1);
    expect(parsed.byDay[0]).toMatchObject({
      date: '2026-11-28',
      count: 1,
      jobs: [{ title: 'Frontend Engineer' }],
    });
  });

  it('exports all scope grouped by day newest first', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-export-'));
    dirs.push(dir);
    const now = new Date(2026, 10, 28, 15, 4, 9);

    const path = exportJobsToDocs(
      [
        {
          id: '1',
          source: JobSource.SIMPLIFY,
          title: 'Older',
          company: 'A',
          status: JobStatus.SUBMITTED,
          discoveredAt: new Date(2026, 10, 27, 9, 0, 0),
          updatedAt: new Date(2026, 10, 27, 9, 0, 0),
        },
        {
          id: '2',
          source: JobSource.SIMPLIFY,
          title: 'Newer',
          company: 'B',
          status: JobStatus.SUBMITTED,
          discoveredAt: new Date(2026, 10, 28, 9, 0, 0),
          updatedAt: new Date(2026, 10, 28, 9, 0, 0),
        },
      ],
      { scope: 'all', exportDir: dir, now }
    );

    const parsed = JSON.parse(readFileSync(path, 'utf8')) as {
      scope: string;
      count: number;
      day?: string;
      byDay: Array<{ date: string; count: number }>;
    };
    expect(parsed.scope).toBe('all');
    expect(parsed.day).toBeUndefined();
    expect(parsed.count).toBe(2);
    expect(parsed.byDay.map((d) => d.date)).toEqual(['2026-11-28', '2026-11-27']);
    expect(parsed.byDay.map((d) => d.count)).toEqual([1, 1]);
  });
});
