import type { DiscoveredJob, WorkplaceType } from '../../../../platform/job-kernel/domain/entities/Job.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';

export type FilterDecision = 'ACCEPT' | 'REJECT' | 'NEEDS_REVIEW';

export interface FilterOutcome {
  decision: FilterDecision;
  reason: string;
}

const CHICAGO_MARKERS = [
  'chicago',
  'illinois',
  'chicagoland',
  'evanston',
  'naperville',
  'schaumburg',
  'oak park',
];

/** Clear non-US / exclusive foreign regions for REMOTE roles. */
const NON_US_REMOTE_MARKERS = [
  'europe',
  'emea',
  'apac',
  'asia',
  'india',
  'australia',
  'canada',
  'toronto',
  'vancouver',
  'montreal',
  'london',
  'united kingdom',
  'uk only',
  'u.k.',
  'brazil',
  'mexico',
  'latam',
  'latin america',
  'africa',
  'middle east',
  'new zealand',
  'singapore',
  'philippines',
  'germany',
  'france',
  'netherlands',
  'portugal',
  'spain',
  'denmark',
  'sweden',
  'stockholm',
  'bengaluru',
  'bangalore',
];

function normalize(value: string | undefined): string {
  return (value ?? '').toLowerCase().trim();
}

/**
 * Normalize role titles/keywords so compound variants match:
 * "Front End" / "Front-End" ↔ "Frontend", "Full Stack" ↔ "Fullstack", etc.
 */
export function normalizeRoleText(value: string | undefined): string {
  let text = normalize(value);
  if (!text) return '';
  // Hyphens/slashes → spaces so "front-end" becomes "front end" before collapse.
  text = text.replace(/[-_/]+/g, ' ');
  text = text.replace(/[^\w\s]+/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  text = text
    .replace(/\bfront\s+end\b/g, 'frontend')
    .replace(/\bfull\s+stack\b/g, 'fullstack')
    .replace(/\bback\s+end\b/g, 'backend');
  return text;
}

function isChicagoMetro(location: string): boolean {
  if (!location) return false;
  if (CHICAGO_MARKERS.some((m) => location.includes(m))) return true;
  // Prefer ", il" / " il " over bare "il" (avoids matching "brazil", "chile").
  if (/(^|[\s,])il([\s,]|$)/.test(location)) return true;
  return false;
}

function hasUsRemoteSignal(location: string): boolean {
  if (!location) return false;
  if (location.includes('united states')) return true;
  if (location.includes('u.s.')) return true;
  if (/\busa\b/.test(location)) return true;
  if (/\bus-?remote\b/.test(location)) return true;
  if (/\bremote[-\s]?us\b/.test(location)) return true;
  if (/\bus\b/.test(location)) return true;
  if (isChicagoMetro(location)) return true;
  return false;
}

/** US state / DC abbreviations for domestic hybrid (e.g. "New York, NY"). */
const US_STATE_ABBR =
  /\b(a[lkzr]|c[aot]|d[ce]|fl|ga|hi|i[adln]|k[sy]|la|m[adehinost]|n[cdehjmv]|o[hkr]|p[ar]|ri|s[cd]|t[nxl]|ut|v[ait]|w[aivy])\b/;

const US_CITY_MARKERS = [
  'new york',
  'nyc',
  'brooklyn',
  'manhattan',
  'los angeles',
  'san francisco',
  'seattle',
  'austin',
  'dallas',
  'houston',
  'denver',
  'boston',
  'atlanta',
  'miami',
  'phoenix',
  'portland',
  'minneapolis',
  'detroit',
  'philadelphia',
  'washington',
  'dc',
];

function hasUsDomesticLocationSignal(location: string): boolean {
  if (!location) return false;
  if (hasUsRemoteSignal(location)) return true;
  if (US_STATE_ABBR.test(location)) return true;
  if (US_CITY_MARKERS.some((m) => location.includes(m))) return true;
  return false;
}

function hasExclusiveNonUsRemote(location: string): boolean {
  if (!location) return false;
  const hasNonUs = NON_US_REMOTE_MARKERS.some((m) => location.includes(m));
  if (!hasNonUs) return false;
  // Multi-region lists that also include US stay eligible.
  if (hasUsRemoteSignal(location)) return false;
  return true;
}

function isAmbiguousRemoteLocation(location: string): boolean {
  if (!location) return true;
  return (
    location === 'remote' ||
    location === 'anywhere' ||
    location === 'worldwide' ||
    location === 'global' ||
    location === 'telecommute'
  );
}

/** Levels / tracks we do not want (Lead is allowed). */
const EXCLUDED_TITLE_PATTERNS: RegExp[] = [
  /\bstaff\b/,
  /\bprincipal\b/,
  /\bdistinguished\b/,
  /\bfellow\b/,
  /\bdirector\b/,
  /\bmanager\b/,
  /\bvp\b/,
  /\bvice\s+president\b/,
  /\bhead\s+of\b/,
  /\barchitect\b/,
];

export function titleHasExcludedLevel(title: string): boolean {
  const normalized = normalizeRoleText(title);
  if (!normalized) return false;
  return EXCLUDED_TITLE_PATTERNS.some((pattern) => pattern.test(normalized));
}

function hasEngineerOrDeveloper(normalizedTitle: string): boolean {
  return /\b(engineer|developer)\b/.test(normalizedTitle);
}

/** Exact titles (after normalizeRoleText) allowed beyond Frontend/Fullstack/React/JS-TS tracks. */
const EXACT_ALLOWED_TITLES = new Set([
  'software engineer',
  'senior software engineer',
  'forward deployed engineer',
  'forward deployed software engineer',
]);

/**
 * Target IC tracks: Frontend, Full-Stack, React, or JS/TS engineer/developer,
 * plus a small exact-title allowlist (Software Engineer / Forward Deployed …).
 * Junior / mid / senior / lead prefixes are fine on track titles;
 * Staff/Principal/etc. are excluded separately.
 */
export function titleMatchesTargetRole(title: string): boolean {
  const normalized = normalizeRoleText(title);
  if (!normalized || !hasEngineerOrDeveloper(normalized)) return false;

  if (EXACT_ALLOWED_TITLES.has(normalized)) return true;

  if (/\bfrontend\b/.test(normalized)) return true;
  if (/\bfullstack\b/.test(normalized)) return true;
  if (/\breact\b/.test(normalized)) return true;
  if (/\b(javascript|typescript)\b/.test(normalized)) return true;
  // Standalone JS/TS tokens (avoid matching inside longer words — word boundaries).
  if (/\bjs\b/.test(normalized) || /\bts\b/.test(normalized)) return true;
  return false;
}

/** @deprecated Prefer titleMatchesTargetRole; kept for call sites that still pass keywords. */
export function titleMatchesKeywords(title: string, _keywords: string[]): boolean {
  return titleMatchesTargetRole(title);
}

function workplaceAllowed(
  workplace: WorkplaceType | undefined,
  allowed: WorkplaceType[]
): FilterDecision {
  if (!workplace) return 'NEEDS_REVIEW';
  return allowed.includes(workplace) ? 'ACCEPT' : 'REJECT';
}

function remoteLocationEligible(
  location: string,
  criteria: JobSearchCriteria
): FilterDecision {
  if (hasExclusiveNonUsRemote(location)) {
    return 'REJECT';
  }

  const scope = criteria.locationScope;

  if (scope === 'CHICAGO_METRO') {
    if (isChicagoMetro(location)) return 'ACCEPT';
    // Bare / ambiguous remote needs human review; clear non-Chicago US remote is out of scope.
    if (!location || isAmbiguousRemoteLocation(location)) {
      return 'NEEDS_REVIEW';
    }
    return 'REJECT';
  }

  if (hasUsRemoteSignal(location)) {
    return 'ACCEPT';
  }
  // Empty / bare Remote / Anywhere → treat as US nationwide when enabled.
  const nationwideCandidate =
    !location ||
    isAmbiguousRemoteLocation(location) ||
    (location.includes('remote') &&
      !NON_US_REMOTE_MARKERS.some((m) => location.includes(m)));
  if (nationwideCandidate) {
    return criteria.includeNationwideRemote ? 'ACCEPT' : 'NEEDS_REVIEW';
  }
  return 'REJECT';
}

function hybridLocationEligible(
  location: string,
  criteria: JobSearchCriteria
): FilterDecision {
  if (!location) return 'NEEDS_REVIEW';

  if (criteria.locationScope === 'US_REMOTE_HYBRID') {
    if (hasExclusiveNonUsRemote(location)) return 'REJECT';
    if (hasUsDomesticLocationSignal(location)) return 'ACCEPT';
    return 'REJECT';
  }

  // CHICAGO_METRO and CHICAGO_PLUS_US_REMOTE: hybrid stays Chicago metro.
  return isChicagoMetro(location) ? 'ACCEPT' : 'REJECT';
}

function locationEligible(
  job: DiscoveredJob,
  criteria: JobSearchCriteria
): FilterDecision {
  const location = normalize(job.location);

  if (job.workplaceType === 'ONSITE') {
    if (!location) return 'NEEDS_REVIEW';
    return isChicagoMetro(location) ? 'ACCEPT' : 'REJECT';
  }

  if (job.workplaceType === 'HYBRID') {
    return hybridLocationEligible(location, criteria);
  }

  if (job.workplaceType === 'REMOTE') {
    return remoteLocationEligible(location, criteria);
  }

  return 'NEEDS_REVIEW';
}

export class JobFilteringService {
  evaluate(job: DiscoveredJob, criteria: JobSearchCriteria): FilterOutcome {
    if (criteria.excludePreviouslyApplied && job.alreadyApplied) {
      return { decision: 'REJECT', reason: 'previously_applied' };
    }

    if (titleHasExcludedLevel(job.title)) {
      return { decision: 'REJECT', reason: 'title_level_excluded' };
    }

    if (!titleMatchesTargetRole(job.title)) {
      return { decision: 'REJECT', reason: 'title_not_relevant' };
    }

    const workplace = workplaceAllowed(job.workplaceType, criteria.workplaceTypes);
    if (workplace === 'REJECT') {
      return { decision: 'REJECT', reason: 'workplace_type_mismatch' };
    }

    const location = locationEligible(job, criteria);
    if (location === 'REJECT') {
      return { decision: 'REJECT', reason: 'location_ineligible' };
    }

    if (
      criteria.excludeExplicitNoSponsorship &&
      job.sponsorshipStatus === 'NOT_SUPPORTED'
    ) {
      return { decision: 'REJECT', reason: 'explicit_no_sponsorship' };
    }

    if (workplace === 'NEEDS_REVIEW' || location === 'NEEDS_REVIEW') {
      return { decision: 'NEEDS_REVIEW', reason: 'insufficient_location_or_workplace_data' };
    }

    return { decision: 'ACCEPT', reason: 'matched_criteria' };
  }
}
