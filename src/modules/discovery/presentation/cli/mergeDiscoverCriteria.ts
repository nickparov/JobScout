import type { WorkplaceType } from '../../../../platform/job-kernel/domain/entities/Job.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';
import {
  includeNationwideRemoteForScope,
  isLocationScope,
  type LocationScope,
} from '../../domain/types/LocationScope.js';
import type { CliArgs } from './parseArgs.js';

const WORKPLACE_VALUES = new Set<WorkplaceType>(['REMOTE', 'HYBRID', 'ONSITE']);

export function parseKeywords(values: string[] | undefined): string[] | undefined {
  if (!values || values.length === 0) return undefined;
  const keywords = values
    .flatMap((value) => value.split(','))
    .map((value) => value.trim())
    .filter(Boolean);
  return keywords.length > 0 ? keywords : undefined;
}

export function parseWorkplaceTypes(value: string | undefined): WorkplaceType[] | undefined {
  if (!value) return undefined;
  const types = value
    .split(',')
    .map((part) => part.trim().toUpperCase())
    .filter((part): part is WorkplaceType => WORKPLACE_VALUES.has(part as WorkplaceType));
  return types.length > 0 ? types : undefined;
}

export function parseLocationScope(value: string | undefined): LocationScope | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toUpperCase();
  return isLocationScope(normalized) ? normalized : undefined;
}

/** CLI overrides win; omitted flags keep config/env defaults. */
export function mergeDiscoverCriteria(
  base: JobSearchCriteria,
  args: Pick<
    CliArgs,
    | 'limit'
    | 'keywords'
    | 'location'
    | 'workplace'
    | 'locationScope'
    | 'maxPages'
    | 'nationwideRemote'
  >
): JobSearchCriteria {
  const keywords = parseKeywords(args.keywords);
  const workplaceTypes = parseWorkplaceTypes(args.workplace);
  const locationScope = parseLocationScope(args.locationScope);
  const maxResults =
    args.limit !== undefined && Number.isFinite(args.limit) && args.limit > 0
      ? Math.floor(args.limit)
      : base.maxResults;
  const maxPagesPerQuery =
    args.maxPages !== undefined && Number.isFinite(args.maxPages) && args.maxPages > 0
      ? Math.floor(args.maxPages)
      : base.maxPagesPerQuery;

  const derivedNationwide =
    locationScope != null
      ? includeNationwideRemoteForScope(locationScope)
      : undefined;

  return {
    ...base,
    ...(keywords ? { keywords } : {}),
    ...(args.location !== undefined && args.location.trim().length > 0
      ? { location: args.location.trim() }
      : {}),
    ...(workplaceTypes ? { workplaceTypes } : {}),
    ...(locationScope ? { locationScope } : {}),
    ...(maxResults !== undefined ? { maxResults } : {}),
    ...(maxPagesPerQuery !== undefined ? { maxPagesPerQuery } : {}),
    // Explicit nationwide flag wins over scope-derived value when both are set.
    ...(args.nationwideRemote !== undefined
      ? { includeNationwideRemote: args.nationwideRemote }
      : derivedNationwide !== undefined
        ? { includeNationwideRemote: derivedNationwide }
        : {}),
  };
}
