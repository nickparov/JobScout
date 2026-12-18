import { describe, expect, it } from 'vitest';
import {
  JobFilteringService,
  titleHasExcludedLevel,
  titleMatchesTargetRole,
} from '../../../../src/modules/discovery/application/services/JobFilteringService.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import type { DiscoveredJob } from '../../../../src/platform/job-kernel/domain/entities/Job.js';
import type { JobSearchCriteria } from '../../../../src/modules/discovery/domain/types/JobSearchCriteria.js';

const baseCriteria: JobSearchCriteria = {
  keywords: ['Frontend Engineer', 'React Developer'],
  location: 'Chicago, IL',
  workplaceTypes: ['REMOTE', 'HYBRID'],
  locationScope: 'CHICAGO_PLUS_US_REMOTE',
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

  describe('title role gates', () => {
    it('accepts Frontend / Full-Stack / React / Node / Next / UI / Web / Product / JS-TS engineer-developer titles', () => {
      for (const title of [
        'Senior Frontend Engineer',
        'Mid-Level Full Stack Engineer',
        'Lead React Developer',
        'TypeScript Engineer',
        'JavaScript Developer',
        'Front End Engineer',
        'Full-Stack Engineer',
        'React Engineer',
        'Node.js Engineer',
        'Senior Node Developer',
        'Next.js Engineer',
        'Senior UI Engineer',
        'Web Developer',
        'Senior Product Engineer',
        'TS Engineer',
        'JS Developer',
      ]) {
        expect(titleMatchesTargetRole(title), title).toBe(true);
        expect(titleHasExcludedLevel(title), title).toBe(false);
        const outcome = service.evaluate(
          job({
            title,
            company: 'Acme',
            location: 'Chicago, IL',
            workplaceType: 'HYBRID',
          }),
          baseCriteria
        );
        expect(outcome.decision, title).toBe('ACCEPT');
      }
    });

    it('accepts exact Mid/Senior/Lead Software Engineer and Forward Deployed Engineer titles', () => {
      for (const title of [
        'Software Engineer',
        'Senior Software Engineer',
        'Lead Software Engineer',
        'Software Developer',
        'Senior Software Developer',
        'Software Engineer II',
        'Software Engineer III',
        'Software Engineer 2',
        'Software Engineer 3',
        'Forward Deployed Engineer',
        'Forward Deployed Software Engineer',
        'Forward-Deployed Engineer',
      ]) {
        expect(titleMatchesTargetRole(title), title).toBe(true);
        expect(titleHasExcludedLevel(title), title).toBe(false);
        const outcome = service.evaluate(
          job({
            title,
            company: 'Acme',
            location: 'Chicago, IL',
            workplaceType: 'HYBRID',
          }),
          baseCriteria
        );
        expect(outcome.decision, title).toBe('ACCEPT');
      }
    });

    it('rejects Staff+, Junior/Intern/I, non-web tracks, and non-allowlisted SE variants', () => {
      const cases: Array<{ title: string; reason: string }> = [
        { title: 'Staff Software Engineer', reason: 'title_level_excluded' },
        { title: 'Principal Frontend Engineer', reason: 'title_level_excluded' },
        { title: 'Distinguished Engineer', reason: 'title_level_excluded' },
        { title: 'Engineering Fellow', reason: 'title_level_excluded' },
        { title: 'Engineering Manager', reason: 'title_level_excluded' },
        { title: 'Director of Engineering', reason: 'title_level_excluded' },
        { title: 'VP of Engineering', reason: 'title_level_excluded' },
        { title: 'Head of Engineering', reason: 'title_level_excluded' },
        { title: 'Software Architect', reason: 'title_level_excluded' },
        { title: 'Junior Full Stack Engineer', reason: 'title_level_excluded' },
        { title: 'Software Engineer Intern', reason: 'title_level_excluded' },
        { title: 'Entry Level Frontend Developer', reason: 'title_level_excluded' },
        { title: 'New Grad Software Engineer', reason: 'title_level_excluded' },
        { title: 'Software Engineer I', reason: 'title_level_excluded' },
        { title: 'React Native Engineer', reason: 'title_level_excluded' },
        { title: 'Senior Mobile Engineer', reason: 'title_level_excluded' },
        { title: 'TypeScript SDET', reason: 'title_level_excluded' },
        { title: 'Frontend QA Engineer', reason: 'title_level_excluded' },
        { title: 'DevOps Engineer', reason: 'title_level_excluded' },
        { title: 'Sales Engineer', reason: 'title_level_excluded' },
        { title: 'Backend Software Engineer', reason: 'title_not_relevant' },
        { title: 'Backend Engineer', reason: 'title_not_relevant' },
      ];

      for (const { title, reason } of cases) {
        const outcome = service.evaluate(
          job({
            title,
            company: 'Acme',
            location: 'Chicago, IL',
            workplaceType: 'HYBRID',
          }),
          baseCriteria
        );
        expect(outcome.decision, title).toBe('REJECT');
        expect(outcome.reason, title).toBe(reason);
      }
    });

    it('does not exclude Lead titles that match a target track', () => {
      expect(titleHasExcludedLevel('Lead Frontend Engineer')).toBe(false);
      expect(titleMatchesTargetRole('Lead Frontend Engineer')).toBe(true);
    });
  });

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

  it('rejects hybrid outside Chicago under Chicago scopes', () => {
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

  it('accepts NYC hybrid under US_REMOTE_HYBRID scope', () => {
    const outcome = service.evaluate(
      job({
        title: 'Frontend Engineer',
        company: 'NYC Hybrid',
        location: 'New York, NY',
        workplaceType: 'HYBRID',
      }),
      {
        ...baseCriteria,
        locationScope: 'US_REMOTE_HYBRID',
        includeNationwideRemote: true,
      }
    );
    expect(outcome.decision).toBe('ACCEPT');
  });

  it('rejects non-US hybrid under US_REMOTE_HYBRID scope', () => {
    const outcome = service.evaluate(
      job({
        title: 'Frontend Engineer',
        company: 'London Hybrid',
        location: 'London, UK',
        workplaceType: 'HYBRID',
      }),
      {
        ...baseCriteria,
        locationScope: 'US_REMOTE_HYBRID',
        includeNationwideRemote: true,
      }
    );
    expect(outcome.decision).toBe('REJECT');
  });

  it('rejects clear US remote outside Chicago under CHICAGO_METRO', () => {
    const outcome = service.evaluate(
      job({
        title: 'React Developer',
        company: 'Remote Co',
        location: 'Remote - United States',
        workplaceType: 'REMOTE',
      }),
      {
        ...baseCriteria,
        locationScope: 'CHICAGO_METRO',
        includeNationwideRemote: false,
      }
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
      {
        ...baseCriteria,
        locationScope: 'CHICAGO_METRO',
        includeNationwideRemote: false,
      }
    );
    expect(outcome.decision).toBe('NEEDS_REVIEW');
  });

  describe('US_REMOTE location mode', () => {
    const usRemoteCriteria: JobSearchCriteria = {
      ...baseCriteria,
      locationScope: 'US_REMOTE_HYBRID',
      workplaceTypes: ['REMOTE'],
      includeNationwideRemote: true,
    };

    it('rejects Remote Poland and Remote UK', () => {
      for (const location of [
        'REMOTE POLAND',
        'Remote - Poland',
        'REMOTE UK',
        'Remote, UK',
      ]) {
        const outcome = service.evaluate(
          job({
            title: 'React Developer',
            company: 'Intl',
            location,
            workplaceType: 'REMOTE',
          }),
          usRemoteCriteria
        );
        expect(outcome.decision, location).toBe('REJECT');
      }
    });

    it('accepts bare Remote and empty location as nationwide', () => {
      for (const location of ['Remote', '', undefined]) {
        const outcome = service.evaluate(
          job({
            title: 'React Developer',
            company: 'Anywhere Co',
            ...(location !== undefined ? { location } : {}),
            workplaceType: 'REMOTE',
          }),
          usRemoteCriteria
        );
        expect(outcome.decision, String(location)).toBe('ACCEPT');
      }
    });

    it('accepts clear US remote signals', () => {
      for (const location of [
        'Remote - United States',
        'US Remote',
        'Remote - New York, NY',
      ]) {
        const outcome = service.evaluate(
          job({
            title: 'React Developer',
            company: 'US Co',
            location,
            workplaceType: 'REMOTE',
          }),
          usRemoteCriteria
        );
        expect(outcome.decision, location).toBe('ACCEPT');
      }
    });
  });

  it('accepts Wheeling and north/northwest Chicago suburbs for CHICAGO_METRO', () => {
    const chicagoCriteria: JobSearchCriteria = {
      ...baseCriteria,
      locationScope: 'CHICAGO_METRO',
      workplaceTypes: ['REMOTE', 'HYBRID', 'ONSITE'],
    };
    for (const location of ['Wheeling', 'Northbrook', 'Deerfield', 'Rosemont']) {
      const outcome = service.evaluate(
        job({
          title: 'Senior Full Stack Engineer',
          company: 'Suburb Co',
          location,
          workplaceType: 'HYBRID',
        }),
        chicagoCriteria
      );
      expect(outcome.decision, location).toBe('ACCEPT');
    }
  });
});
