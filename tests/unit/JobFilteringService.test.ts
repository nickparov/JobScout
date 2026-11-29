import { describe, expect, it } from 'vitest';
import { JobFilteringService } from '../../src/application/services/JobFilteringService.js';
import { JobSource } from '../../src/domain/enums/JobSource.js';
import type { DiscoveredJob } from '../../src/domain/entities/Job.js';
import type { JobSearchCriteria } from '../../src/domain/types/JobSearchCriteria.js';

const baseCriteria: JobSearchCriteria = {
  keywords: ['Frontend Engineer', 'React Developer'],
  location: 'Chicago, IL',
  workplaceTypes: ['REMOTE', 'HYBRID'],
  includeNationwideRemote: true,
  includePersonalizedMatches: true,
  includeKeywordSearch: true,
  excludePreviouslyApplied: true,
  excludeExplicitNoSponsorship: true,
};

function job(partial: Partial<DiscoveredJob> & Pick<DiscoveredJob, 'title' | 'company'>): DiscoveredJob {
  return {
    source: JobSource.SIMPLIFY,
    ...partial,
  };
}

describe('JobFilteringService', () => {
  const service = new JobFilteringService();

  it('accepts Chicago hybrid frontend roles', () => {
    const outcome = service.evaluate(
      job({
        title: 'Senior Frontend Engineer',
        company: 'Acme',
        location: 'Chicago, IL',
        workplaceType: 'HYBRID',
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('ACCEPT');
  });

  it('accepts remote US roles when nationwide remote is enabled', () => {
    const outcome = service.evaluate(
      job({
        title: 'React Developer',
        company: 'Remote Co',
        location: 'Remote - United States',
        workplaceType: 'REMOTE',
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('ACCEPT');
  });

  it('accepts US-Remote shorthand', () => {
    const outcome = service.evaluate(
      job({
        title: 'React Developer',
        company: 'Remote Co',
        location: 'US-Remote',
        workplaceType: 'REMOTE',
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('ACCEPT');
  });

  it('accepts multi-city remote lists that include USA', () => {
    const outcome = service.evaluate(
      job({
        title: 'Frontend Engineer',
        company: 'Multi',
        location: 'Canada, Germany, UK, USA',
        workplaceType: 'REMOTE',
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('ACCEPT');
  });

  it('rejects onsite-only California roles', () => {
    const outcome = service.evaluate(
      job({
        title: 'Frontend Engineer',
        company: 'CA Corp',
        location: 'San Francisco, CA',
        workplaceType: 'ONSITE',
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('REJECT');
  });

  it('rejects hybrid outside Chicago', () => {
    const outcome = service.evaluate(
      job({
        title: 'Frontend Engineer',
        company: 'NYC Hybrid',
        location: 'New York, NY',
        workplaceType: 'HYBRID',
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('REJECT');
  });

  it('rejects explicit no sponsorship when configured', () => {
    const outcome = service.evaluate(
      job({
        title: 'Frontend Engineer',
        company: 'NoVisa Inc',
        location: 'Chicago, IL',
        workplaceType: 'HYBRID',
        sponsorshipStatus: 'NOT_SUPPORTED',
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('REJECT');
    expect(outcome.reason).toBe('explicit_no_sponsorship');
  });

  it('does not reject when sponsorship is unknown', () => {
    const outcome = service.evaluate(
      job({
        title: 'Frontend Engineer',
        company: 'Unknown Visa',
        location: 'Chicago, IL',
        workplaceType: 'HYBRID',
        sponsorshipStatus: 'UNKNOWN',
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('ACCEPT');
  });

  it('rejects previously applied jobs', () => {
    const outcome = service.evaluate(
      job({
        title: 'Frontend Engineer',
        company: 'Acme',
        location: 'Chicago, IL',
        workplaceType: 'HYBRID',
        alreadyApplied: true,
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('REJECT');
    expect(outcome.reason).toBe('previously_applied');
  });

  it('rejects non-US remote regions', () => {
    for (const location of [
      'Remote - APAC only',
      'Europe',
      'Toronto',
      'London; Stockholm',
      'Brazil - Remote',
      'India',
      'Denmark, Germany, Netherlands',
    ]) {
      const outcome = service.evaluate(
        job({
          title: 'React Developer',
          company: 'Intl',
          location,
          workplaceType: 'REMOTE',
        }),
        baseCriteria
      );
      expect(outcome.decision, location).toBe('REJECT');
    }
  });

  it('accepts bare remote as US nationwide when enabled', () => {
    const outcome = service.evaluate(
      job({
        title: 'React Developer',
        company: 'Anywhere Co',
        location: 'Remote',
        workplaceType: 'REMOTE',
      }),
      baseCriteria
    );
    expect(outcome.decision).toBe('ACCEPT');
  });

  it('needs review for bare remote when nationwide is disabled', () => {
    const outcome = service.evaluate(
      job({
        title: 'React Developer',
        company: 'Anywhere Co',
        location: 'Remote',
        workplaceType: 'REMOTE',
      }),
      { ...baseCriteria, includeNationwideRemote: false }
    );
    expect(outcome.decision).toBe('NEEDS_REVIEW');
  });
});
