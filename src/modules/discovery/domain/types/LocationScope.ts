export const LOCATION_SCOPES = [
  'CHICAGO_METRO',
  'CHICAGO_PLUS_US_REMOTE',
  'US_REMOTE_HYBRID',
] as const;

export type LocationScope = (typeof LOCATION_SCOPES)[number];

/** Nationwide / ambiguous US remote is allowed for every scope except Chicago-metro-only. */
export function includeNationwideRemoteForScope(scope: LocationScope): boolean {
  return scope !== 'CHICAGO_METRO';
}

export function isLocationScope(value: string): value is LocationScope {
  return (LOCATION_SCOPES as readonly string[]).includes(value);
}
