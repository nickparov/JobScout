import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import type { Job } from '../../../../src/platform/job-kernel/domain/entities/Job.js';
import {
  exportDiscoverCompanyList,
  formatCompanyApplyList,
  formatMdY,
} from '../../../../src/modules/discovery/presentation/cli/discoverCompanyList.js';

function job(partial: Partial<Job> & Pick<Job, 'company' | 'status'>): Job {
  return {
    id: partial.id ?? '1',
    source: JobSource.GREENHOUSE,
    title: partial.title ?? 'Frontend Engineer',
    company: partial.company,
    status: partial.status,
    discoveredAt: partial.discoveredAt ?? new Date('2026-11-28T15:00:00'),
    updatedAt: partial.updatedAt ?? new Date('2026-11-28T15:00:00'),
    applicationUrl: partial.applicationUrl ?? 'https://example.com/apply',
  };
}

describe('discoverCompanyList', () => {
  it('formats company, apply URL, and applied flag', () => {
    const withoutUrl: Job = {
      id: '3',
      source: JobSource.GREENHOUSE,
      title: 'Frontend Engineer',
      company: 'NoUrl',
      status: JobStatus.DISCOVERED,
      discoveredAt: new Date('2026-11-28T15:00:00'),
      updatedAt: new Date('2026-11-28T15:00:00'),
    };
    const text = formatCompanyApplyList([
      job({ company: 'Acme', status: JobStatus.PENDING }),
      job({
        id: '2',
        company: 'Beta',
        status: JobStatus.SUBMITTED,
        applicationUrl: 'https://example.com/beta',
      }),
      withoutUrl,
    ]);
    expect(text).toContain('Acme\nhttps://example.com/apply\napplied: no');
    expect(text).toContain('Beta\nhttps://example.com/beta\napplied: yes');
    expect(text).not.toContain('NoUrl');
  });

  it('exports today list to docs/exports-style path', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-discover-export-'));
    const now = new Date('2026-11-28T15:00:00');
    const path = exportDiscoverCompanyList(
      [
        job({ company: 'Acme', status: JobStatus.PENDING, discoveredAt: now }),
        job({
          id: 'old',
          company: 'Old',
          status: JobStatus.PENDING,
          discoveredAt: new Date('2026-11-01T12:00:00'),
          applicationUrl: 'https://example.com/old',
        }),
      ],
      { scope: 'today', exportDir: dir, now }
    );
    const body = readFileSync(path, 'utf8');
    expect(body).toContain(`Discover export — ${formatMdY(now)}`);
    expect(body).toContain('Acme');
    expect(body).not.toContain('Old');
  });

  it('exports today excluding SUBMITTED', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-discover-unsub-'));
    const now = new Date('2026-11-28T15:00:00');
    const path = exportDiscoverCompanyList(
      [
        job({ company: 'PendingCo', status: JobStatus.PENDING, discoveredAt: now }),
        job({
          id: '2',
          company: 'DoneCo',
          status: JobStatus.SUBMITTED,
          discoveredAt: now,
          applicationUrl: 'https://example.com/done',
        }),
        job({
          id: '3',
          company: 'AbortedCo',
          status: JobStatus.ABORTED,
          discoveredAt: now,
          applicationUrl: 'https://example.com/aborted',
        }),
      ],
      {
        scope: 'today',
        exportDir: dir,
        now,
        excludeStatuses: [JobStatus.SUBMITTED],
        filenamePrefix: 'discover-unsubmitted',
        headerLabel: `${formatMdY(now)} (not SUBMITTED)`,
      }
    );
    expect(path).toContain('discover-unsubmitted-');
    const body = readFileSync(path, 'utf8');
    expect(body).toContain('(not SUBMITTED)');
    expect(body).toContain('PendingCo');
    expect(body).toContain('AbortedCo');
    expect(body).not.toContain('DoneCo');
  });
});
