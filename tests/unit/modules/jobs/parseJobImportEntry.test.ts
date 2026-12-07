import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseJobImportEntry } from '../../../../src/modules/jobs/application/util/parseJobImportEntry.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';

function expectedExternalId(applicationUrl: string): string {
  return createHash('sha256').update(applicationUrl).digest('hex').slice(0, 32);
}

describe('parseJobImportEntry', () => {
  it('parses a valid job object as EXTERNAL with hashed externalId', () => {
    const applicationUrl = 'https://boards.greenhouse.io/acme/jobs/1';
    const job = parseJobImportEntry({
      id: 'should-ignore',
      status: 'SUBMITTED',
      discoveredAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-02T00:00:00.000Z',
      source: 'GREENHOUSE',
      externalId: 'file-external-id',
      title: 'Engineer',
      company: 'Acme',
      applicationUrl,
      location: 'Chicago',
      workplaceType: 'HYBRID',
      postedAt: '2024-06-01T12:00:00.000Z',
    });

    expect(job).toEqual({
      source: JobSource.EXTERNAL,
      externalId: expectedExternalId(applicationUrl),
      title: 'Engineer',
      company: 'Acme',
      applicationUrl,
      location: 'Chicago',
      workplaceType: 'HYBRID',
      postedAt: new Date('2024-06-01T12:00:00.000Z'),
    });
  });

  it('rejects missing required fields and bad enums', () => {
    expect(parseJobImportEntry({ title: 'T', company: 'C' })).toBeNull();
    expect(
      parseJobImportEntry({
        title: 'T',
        company: 'C',
        applicationUrl: 'not-a-url',
      })
    ).toBeNull();
    expect(
      parseJobImportEntry({
        title: 'T',
        company: 'C',
        applicationUrl: 'https://example.com/apply',
        workplaceType: 'SPACE',
      })
    ).toBeNull();
  });

  it('unwraps LinkedIn safety application URLs and hashes the destination', () => {
    const destination = 'https://example.com/apply';
    const job = parseJobImportEntry({
      source: 'GREENHOUSE',
      externalId: 'ignored',
      title: 'Role',
      company: 'Co',
      applicationUrl: `https://www.linkedin.com/safety/go/?url=${encodeURIComponent(destination)}`,
    });

    expect(job?.source).toBe(JobSource.EXTERNAL);
    expect(job?.applicationUrl).toBe(destination);
    expect(job?.externalId).toBe(expectedExternalId(destination));
    expect(job?.applicationDestination).toBe('redirect');
  });
});
