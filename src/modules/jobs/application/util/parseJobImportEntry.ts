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

export type ParseJobImportResult =
  | { ok: true; job: DiscoveredJob }
  | { ok: false; reason: string };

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

function fail(reason: string): ParseJobImportResult {
  return { ok: false, reason };
}

/**
 * Validate one JSON object as a Job payload without system fields.
 * Always assigns source=EXTERNAL and externalId from the apply URL hash.
 */
export function parseJobImportEntry(raw: unknown): ParseJobImportResult {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return fail('entry must be an object');
  }

  const record = raw as Record<string, unknown>;
  const title = asNonEmptyString(record.title);
  const company = asNonEmptyString(record.company);
  const applicationUrlRaw = asNonEmptyString(record.applicationUrl);

  const missing: string[] = [];
  if (!title) missing.push('title');
  if (!company) missing.push('company');
  if (!applicationUrlRaw) missing.push('applicationUrl');
  if (missing.length > 0) {
    return fail(`missing required field: ${missing.join(', ')}`);
  }

  const workplaceType = asOptionalString(record.workplaceType);
  if (workplaceType !== undefined && !WORKPLACE_TYPES.has(workplaceType)) {
    return fail(
      `invalid workplaceType: "${workplaceType}" (expected REMOTE|HYBRID|ONSITE)`
    );
  }

  const sponsorshipStatus = asOptionalString(record.sponsorshipStatus);
  if (sponsorshipStatus !== undefined && !SPONSORSHIP_STATUSES.has(sponsorshipStatus)) {
    return fail(
      `invalid sponsorshipStatus: "${sponsorshipStatus}" (expected SUPPORTED|NOT_SUPPORTED|UNKNOWN)`
    );
  }

  const applicationDestination = asOptionalString(record.applicationDestination);
  if (
    applicationDestination !== undefined &&
    !APPLICATION_DESTINATIONS.has(applicationDestination)
  ) {
    return fail(
      `invalid applicationDestination: "${applicationDestination}" (expected direct|redirect|listing)`
    );
  }

  const postedAt = asOptionalDate(record.postedAt);
  if (postedAt === null) {
    return fail('invalid postedAt');
  }

  if (
    record.salaryMin !== undefined &&
    record.salaryMin !== null &&
    asOptionalNumber(record.salaryMin) === undefined
  ) {
    return fail('invalid salaryMin');
  }
  if (
    record.salaryMax !== undefined &&
    record.salaryMax !== null &&
    asOptionalNumber(record.salaryMax) === undefined
  ) {
    return fail('invalid salaryMax');
  }

  const normalized = normalizeImportUrl(applicationUrlRaw as string);
  if (!normalized) {
    return fail('invalid applicationUrl');
  }

  let sourceUrl = asOptionalString(record.sourceUrl);
  if (normalized.unwrapped) {
    sourceUrl = sourceUrl ?? normalized.sourceUrl;
  }

  if (sourceUrl) {
    const normalizedSource = normalizeImportUrl(sourceUrl);
    if (!normalizedSource) {
      return fail('invalid sourceUrl');
    }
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
    ok: true,
    job: {
      source: JobSource.EXTERNAL,
      externalId: externalIdForUrl(normalized.applicationUrl),
      title: title as string,
      company: company as string,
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
    },
  };
}
