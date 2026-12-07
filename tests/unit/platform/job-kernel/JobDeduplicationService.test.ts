import { describe, expect, it } from 'vitest';
import { JobDeduplicationService } from '../../../../src/platform/job-kernel/application/services/JobDeduplicationService.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import type { DiscoveredJob } from '../../../../src/platform/job-kernel/domain/entities/Job.js';

function job(partial: Partial<DiscoveredJob> & Pick<DiscoveredJob, 'title' | 'company'>): DiscoveredJob {
  return { source: JobSource.SIMPLIFY, ...partial };
}

describe('JobDeduplicationService', () => {
  it('dedupes by external id', () => {
    const service = new JobDeduplicationService();
    expect(
      service.isDuplicate(job({ title: 'A', company: 'C', externalId: '1' }))
    ).toBe(false);
    expect(
      service.isDuplicate(job({ title: 'B', company: 'D', externalId: '1' }))
    ).toBe(true);
  });

  it('dedupes by application url', () => {
    const service = new JobDeduplicationService();
    expect(
      service.isDuplicate(
        job({
          title: 'A',
          company: 'C',
          applicationUrl: 'https://boards.example.com/jobs/1?utm_source=x',
        })
      )
    ).toBe(false);
    expect(
      service.isDuplicate(
        job({
          title: 'A2',
          company: 'C2',
          applicationUrl: 'https://boards.example.com/jobs/1',
        })
      )
    ).toBe(true);
  });

  it('uses similarity only when strong ids are absent', () => {
    const service = new JobDeduplicationService();
    expect(
      service.isDuplicate(
        job({ title: 'Frontend Engineer', company: 'Acme', location: 'Chicago' })
      )
    ).toBe(false);
    expect(
      service.isDuplicate(
        job({ title: 'Frontend Engineer', company: 'Acme', location: 'Chicago' })
      )
    ).toBe(true);
  });

  it('dedupes by employer requisition id across sources', () => {
    const service = new JobDeduplicationService();
    expect(
      service.isDuplicate(
        job({
          title: 'A',
          company: 'C',
          source: JobSource.GREENHOUSE,
          employerRequisitionId: 'REQ-9',
        })
      )
    ).toBe(false);
    expect(
      service.isDuplicate(
        job({
          title: 'B',
          company: 'D',
          source: JobSource.LEVER,
          employerRequisitionId: 'REQ-9',
        })
      )
    ).toBe(true);
  });
});

