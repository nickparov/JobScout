import { describe, expect, it } from 'vitest';
import type { JobSearchCriteria } from '../../../../src/modules/discovery/domain/types/JobSearchCriteria.js';
import {
  mergeDiscoverCriteria,
  parseKeywords,
  parseWorkplaceTypes,
} from '../../../../src/modules/discovery/presentation/cli/mergeDiscoverCriteria.js';

const base: JobSearchCriteria = {
  keywords: ['Software Engineer'],
  location: 'Chicago, IL',
  workplaceTypes: ['REMOTE', 'HYBRID'],
  locationScope: 'CHICAGO_PLUS_US_REMOTE',
  includeNationwideRemote: true,
  includePersonalizedMatches: true,
  includeKeywordSearch: true,
  excludePreviouslyApplied: true,
  excludeExplicitNoSponsorship: true,
  maxResults: 500,
  maxPagesPerQuery: 20,
};

describe('mergeDiscoverCriteria', () => {
  it('keeps config defaults when CLI flags are omitted', () => {
    expect(mergeDiscoverCriteria(base, {})).toEqual(base);
  });

  it('overrides keywords, location, workplace, limit, pages, and nationwide flag', () => {
    const merged = mergeDiscoverCriteria(base, {
      keywords: ['Frontend Engineer', 'React Developer,Full Stack Engineer'],
      location: 'Remote, USA',
      workplace: 'REMOTE',
      limit: 40,
      maxPages: 3,
      nationwideRemote: false,
    });

    expect(merged.keywords).toEqual([
      'Frontend Engineer',
      'React Developer',
      'Full Stack Engineer',
    ]);
    expect(merged.location).toBe('Remote, USA');
    expect(merged.workplaceTypes).toEqual(['REMOTE']);
    expect(merged.maxResults).toBe(40);
    expect(merged.maxPagesPerQuery).toBe(3);
    expect(merged.includeNationwideRemote).toBe(false);
  });

  it('derives nationwide remote from locationScope unless nationwide flag set', () => {
    const fromScope = mergeDiscoverCriteria(base, {
      locationScope: 'US_REMOTE_HYBRID',
    });
    expect(fromScope.locationScope).toBe('US_REMOTE_HYBRID');
    expect(fromScope.includeNationwideRemote).toBe(true);

    const metro = mergeDiscoverCriteria(base, {
      locationScope: 'CHICAGO_METRO',
    });
    expect(metro.locationScope).toBe('CHICAGO_METRO');
    expect(metro.includeNationwideRemote).toBe(false);

    const explicit = mergeDiscoverCriteria(base, {
      locationScope: 'CHICAGO_METRO',
      nationwideRemote: true,
    });
    expect(explicit.includeNationwideRemote).toBe(true);
  });
});

describe('parse helpers', () => {
  it('parses comma-separated keywords', () => {
    expect(parseKeywords(['A, B', 'C'])).toEqual(['A', 'B', 'C']);
  });

  it('parses workplace types case-insensitively', () => {
    expect(parseWorkplaceTypes('remote,Hybrid')).toEqual(['REMOTE', 'HYBRID']);
    expect(parseWorkplaceTypes('nope')).toBeUndefined();
  });
});
