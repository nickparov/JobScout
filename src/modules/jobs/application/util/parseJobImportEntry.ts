import type {
  ApplicationDestination,
  DiscoveredJob,
  SponsorshipStatus,
  WorkplaceType,
} from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../platform/job-kernel/domain/enums/JobSource.js';
import { externalIdForUrl, normalizeImportUrl } from './normalizeImportUrl.js';

const WORKPLACE_TYPES = new Set<string>(['REMOTE', 'HYBRID', 'ONSITE']);
const SPONSORSHIP_STATUSES = new Set<string>(['SUPPORTED', 'NOT_SUPPORTED', 'UNKNOWN']);
const APPLICATION_DESTINATIONS = new Set<string>(['direct', 'redirect', 'listing']);

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asOptionalString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return value;
}

function asOptionalDate(value: unknown): Date | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

/**
 * Validate one JSON object as a Job payload without system fields.
 * Always assigns source=EXTERNAL and externalId from the apply URL hash.
 * Returns null when the entry is invalid.
 */
export function parseJobImportEntry(raw: unknown): DiscoveredJob | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const record = raw as Record<string, unknown>;
  const title = asNonEmptyString(record.title);
  const company = asNonEmptyString(record.company);
  const applicationUrlRaw = asNonEmptyString(record.applicationUrl);
  if (!title || !company || !applicationUrlRaw) return null;

  const workplaceType = asOptionalString(record.workplaceType);
  if (workplaceType !== undefined && !WORKPLACE_TYPES.has(workplaceType)) return null;

  const sponsorshipStatus = asOptionalString(record.sponsorshipStatus);
  if (sponsorshipStatus !== undefined && !SPONSORSHIP_STATUSES.has(sponsorshipStatus)) {
    return null;
  }

  const applicationDestination = asOptionalString(record.applicationDestination);
  if (
    applicationDestination !== undefined &&
    !APPLICATION_DESTINATIONS.has(applicationDestination)
  ) {
    return null;
  }

  const postedAt = asOptionalDate(record.postedAt);
  if (postedAt === null) return null;

  if (
    (record.salaryMin !== undefined &&
      record.salaryMin !== null &&
      asOptionalNumber(record.salaryMin) === undefined) ||
    (record.salaryMax !== undefined &&
      record.salaryMax !== null &&
      asOptionalNumber(record.salaryMax) === undefined)
  ) {
    return null;
  }

  const normalized = normalizeImportUrl(applicationUrlRaw);
  if (!normalized) return null;

  let sourceUrl = asOptionalString(record.sourceUrl);
  if (normalized.unwrapped) {
    sourceUrl = sourceUrl ?? normalized.sourceUrl;
  }

  if (sourceUrl) {
    const normalizedSource = normalizeImportUrl(sourceUrl);
    if (!normalizedSource) return null;
    sourceUrl = normalizedSource.unwrapped
      ? (normalizedSource.sourceUrl ?? sourceUrl)
      : normalizedSource.applicationUrl;
  }

  const employerRequisitionId = asOptionalString(record.employerRequisitionId);
  const location = asOptionalString(record.location);
  const employmentType = asOptionalString(record.employmentType);
  const salaryCurrency = asOptionalString(record.salaryCurrency);
  const salaryMin = asOptionalNumber(record.salaryMin);
  const salaryMax = asOptionalNumber(record.salaryMax);

  return {
    source: JobSource.EXTERNAL,
    externalId: externalIdForUrl(normalized.applicationUrl),
    title,
    company,
    applicationUrl: normalized.applicationUrl,
    ...(employerRequisitionId ? { employerRequisitionId } : {}),
    ...(location ? { location } : {}),
    ...(workplaceType ? { workplaceType: workplaceType as WorkplaceType } : {}),
    ...(employmentType ? { employmentType } : {}),
    ...(salaryMin !== undefined ? { salaryMin } : {}),
    ...(salaryMax !== undefined ? { salaryMax } : {}),
    ...(salaryCurrency ? { salaryCurrency } : {}),
    ...(sponsorshipStatus
      ? { sponsorshipStatus: sponsorshipStatus as SponsorshipStatus }
      : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(applicationDestination
      ? { applicationDestination: applicationDestination as ApplicationDestination }
      : normalized.unwrapped
        ? { applicationDestination: 'redirect' }
        : {}),
    ...(postedAt ? { postedAt } : {}),
  };
}
