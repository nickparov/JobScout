import { describe, expect, it } from 'vitest';
import {
  applyDiscoveryLocationMode,
  isDiscoveryLocationMode,
} from '../../../../src/modules/discovery/domain/types/DiscoveryLocationMode.js';
import type { JobSearchCriteria } from '../../../../src/modules/discovery/domain/types/JobSearchCriteria.js';

const base: JobSearchCriteria = {
  keywords: ['Frontend Engineer', 'React Developer'],
  location: 'Chicago, IL',
  workplaceTypes: ['REMOTE', 'HYBRID'],
  locationScope: 'CHICAGO_PLUS_US_REMOTE',
  includeNationwideRemote: true,
  includePersonalizedMatches: true,
  includeKeywordSearch: true,
  excludePreviouslyApplied: true,
  excludeExplicitNoSponsorship: true,
  maxResults: 25,
};

describe('DiscoveryLocationMode', () => {
  it('validates mode ids', () => {
    expect(isDiscoveryLocationMode('CHICAGO')).toBe(true);
    expect(isDiscoveryLocationMode('US_REMOTE')).toBe(true);
    expect(isDiscoveryLocationMode('US_HYBRID')).toBe(true);
    expect(isDiscoveryLocationMode('CHICAGO_METRO')).toBe(false);
  });

  it('applies Chicago aimed mode', () => {
    const next = applyDiscoveryLocationMode(base, 'CHICAGO');
    expect(next.locationScope).toBe('CHICAGO_METRO');
    expect(next.workplaceTypes).toEqual(['REMOTE', 'HYBRID', 'ONSITE']);
    expect(next.includeNationwideRemote).toBe(false);
    expect(next.keywords).toEqual(base.keywords);
    expect(next.maxResults).toBe(25);
  });

  it('applies US remote only mode', () => {
    const next = applyDiscoveryLocationMode(base, 'US_REMOTE');
    expect(next.locationScope).toBe('US_REMOTE_HYBRID');
    expect(next.workplaceTypes).toEqual(['REMOTE']);
    expect(next.includeNationwideRemote).toBe(true);
    expect(next.keywords).toEqual(base.keywords);
  });

  it('applies Hybrid US only mode', () => {
    const next = applyDiscoveryLocationMode(base, 'US_HYBRID');
    expect(next.locationScope).toBe('US_REMOTE_HYBRID');
    expect(next.workplaceTypes).toEqual(['HYBRID']);
    expect(next.includeNationwideRemote).toBe(true);
    expect(next.excludePreviouslyApplied).toBe(true);
  });
});
