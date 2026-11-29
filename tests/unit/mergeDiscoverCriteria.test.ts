import { describe, expect, it } from 'vitest';
import type { JobSearchCriteria } from '../../src/domain/types/JobSearchCriteria.js';
import {
  mergeDiscoverCriteria,
  parseKeywords,
  parseWorkplaceTypes,
} from '../../src/presentation/cli/mergeDiscoverCriteria.js';

const base: JobSearchCriteria = {
  keywords: ['Software Engineer'],
  location: 'Chicago, IL',
  workplaceTypes: ['REMOTE', 'HYBRID'],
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
