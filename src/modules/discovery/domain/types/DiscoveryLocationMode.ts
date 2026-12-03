import type { JobSearchCriteria } from './JobSearchCriteria.js';

export const DISCOVERY_LOCATION_MODES = [
  'CHICAGO',
  'US_REMOTE',
  'US_HYBRID',
] as const;

export type DiscoveryLocationMode = (typeof DISCOVERY_LOCATION_MODES)[number];

export function isDiscoveryLocationMode(
  value: string
): value is DiscoveryLocationMode {
  return (DISCOVERY_LOCATION_MODES as readonly string[]).includes(value);
}

/**
 * Overlay locationScope / workplaceTypes / includeNationwideRemote for a UI
 * discovery location mode. Other criteria fields are preserved.
 */
export function applyDiscoveryLocationMode(
  base: JobSearchCriteria,
  mode: DiscoveryLocationMode
): JobSearchCriteria {
  switch (mode) {
    case 'CHICAGO':
      return {
        ...base,
        locationScope: 'CHICAGO_METRO',
        workplaceTypes: ['REMOTE', 'HYBRID', 'ONSITE'],
        includeNationwideRemote: false,
      };
    case 'US_REMOTE':
      return {
        ...base,
        locationScope: 'US_REMOTE_HYBRID',
        workplaceTypes: ['REMOTE'],
        includeNationwideRemote: true,
      };
    case 'US_HYBRID':
      return {
        ...base,
        locationScope: 'US_REMOTE_HYBRID',
        workplaceTypes: ['HYBRID'],
        includeNationwideRemote: true,
      };
  }
}
