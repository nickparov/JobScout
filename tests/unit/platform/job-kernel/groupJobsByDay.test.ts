import { describe, expect, it } from 'vitest';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import type { Job } from '../../../../src/platform/job-kernel/domain/entities/Job.js';
import {
  dayKey,
  filterJobsForLocalDay,
  groupJobsByDay,
} from '../../../../src/platform/job-kernel/util/groupJobsByDay.js';

function job(partial: Partial<Job> & Pick<Job, 'id' | 'discoveredAt'>): Job {
  return {
    source: JobSource.SIMPLIFY,
    title: 'Engineer',
    company: 'Acme',
    status: JobStatus.SUBMITTED,
    updatedAt: partial.discoveredAt,
    ...partial,
  };
}

describe('groupJobsByDay', () => {
  it('formats local day keys as YYYY-MM-DD', () => {
    expect(dayKey(new Date(2026, 10, 28, 15, 4, 9))).toBe('2026-11-28');
  });

  it('groups by discoveredAt day, newest first', () => {
    const older = job({
      id: '1',
      discoveredAt: new Date(2026, 10, 27, 10, 0, 0),
    });
    const newerA = job({
      id: '2',
      discoveredAt: new Date(2026, 10, 28, 9, 0, 0),
    });
    const newerB = job({
      id: '3',
      discoveredAt: new Date(2026, 10, 28, 18, 0, 0),
    });

    const groups = groupJobsByDay([older, newerA, newerB]);
    expect(groups.map((g) => g.date)).toEqual(['2026-11-28', '2026-11-27']);
    expect(groups[0]?.jobs.map((j) => j.id)).toEqual(['3', '2']);
    expect(groups[1]?.jobs.map((j) => j.id)).toEqual(['1']);
  });

  it('filters to a local calendar day', () => {
    const today = new Date(2026, 10, 28, 12, 0, 0);
    const jobs = [
      job({ id: 'today', discoveredAt: new Date(2026, 10, 28, 1, 0, 0) }),
      job({ id: 'yesterday', discoveredAt: new Date(2026, 10, 27, 23, 0, 0) }),
    ];
    const filtered = filterJobsForLocalDay(jobs, today);
    expect(filtered.map((j) => j.id)).toEqual(['today']);
  });

  it('returns empty groups for empty input', () => {
    expect(groupJobsByDay([])).toEqual([]);
  });
});
