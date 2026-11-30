import { describe, expect, it } from 'vitest';
import { JobSource } from '../../src/domain/enums/JobSource.js';
import { mapAgentCandidate } from '../../src/infrastructure/agents/job-discovery/AgentDiscoveredJobMapper.js';

describe('mapAgentCandidate', () => {
  it('maps verified evidence into a WEB DiscoveredJob', () => {
    const mapped = mapAgentCandidate(
      { evidenceRefs: ['e1'], title: 'Frontend Engineer', company: 'Acme' },
      [
        {
          evidenceRef: 'e1',
          type: 'page_inspect',
          url: 'https://example.com/jobs/1',
          retrievedAt: new Date().toISOString(),
          verification: 'VERIFIED',
          applicationUrl: 'https://example.com/jobs/1/apply',
          workplaceType: 'REMOTE',
          location: 'United States',
        },
      ]
    );
    expect('error' in mapped).toBe(false);
    if ('error' in mapped) return;
    expect(mapped.source).toBe(JobSource.WEB);
    expect(mapped.title).toBe('Frontend Engineer');
    expect(mapped.applicationUrl).toBe('https://example.com/jobs/1/apply');
    expect(mapped.workplaceType).toBe('REMOTE');
  });

  it('preserves ATS source when evidence has sourceId', () => {
    const mapped = mapAgentCandidate(
      { evidenceRefs: ['e1'] },
      [
        {
          evidenceRef: 'e1',
          type: 'adapter',
          url: 'https://boards.greenhouse.io/x/jobs/1',
          retrievedAt: new Date().toISOString(),
          verification: 'VERIFIED',
          title: 'Software Engineer II',
          company: 'Greenhouse Co',
          sourceId: 'GREENHOUSE',
        },
      ]
    );
    expect('error' in mapped).toBe(false);
    if ('error' in mapped) return;
    expect(mapped.source).toBe(JobSource.GREENHOUSE);
  });

  it('rejects missing evidence', () => {
    const mapped = mapAgentCandidate({ evidenceRefs: ['missing'] }, []);
    expect(mapped).toEqual({ error: 'INVALID_EVIDENCE' });
  });
});
