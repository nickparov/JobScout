import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface WorkableJobDto {
  id?: string;
  title?: string;
  url?: string;
  linkoutUrl?: string | null;
  workplace?: string;
  employmentType?: string;
  created?: string;
  updated?: string;
  location?: {
    city?: string;
    subregion?: string;
    countryName?: string;
  };
  locations?: string[];
  company?: {
    title?: string;
    id?: string;
  };
}

function formatLocation(dto: WorkableJobDto): string | undefined {
  if (dto.locations?.length) return dto.locations.filter(Boolean).join(', ');
  const loc = dto.location;
  if (!loc) return undefined;
  return [loc.city, loc.subregion, loc.countryName].filter(Boolean).join(', ') || undefined;
}

export function mapWorkableJob(dto: WorkableJobDto): DiscoveredJob | null {
  if (!dto.id || !dto.title) return null;
  const company = dto.company?.title?.trim();
  if (!company) return null;

  const location = formatLocation(dto);
  const workplaceType = inferWorkplaceType({
    ...(location !== undefined ? { locationText: location } : {}),
    workplaceHint: dto.workplace,
    isRemote: dto.workplace?.toLowerCase() === 'remote',
  });

  const listingUrl = dto.url && /^https?:\/\//i.test(dto.url) ? dto.url : undefined;
  const linkout =
    dto.linkoutUrl && /^https?:\/\//i.test(dto.linkoutUrl) ? dto.linkoutUrl : undefined;

  const postedRaw = dto.updated ?? dto.created;
  let postedAt: Date | undefined;
  if (postedRaw) {
    const parsed = new Date(postedRaw);
    if (!Number.isNaN(parsed.getTime())) postedAt = parsed;
  }

  const job: DiscoveredJob = {
    source: JobSource.WORKABLE,
    externalId: dto.id,
    title: dto.title,
    company,
  };
  if (location) job.location = location;
  if (workplaceType) job.workplaceType = workplaceType;
  if (dto.employmentType) job.employmentType = dto.employmentType;
  if (postedAt) job.postedAt = postedAt;

  if (linkout) {
    job.sourceUrl = listingUrl ?? linkout;
    job.applicationUrl = linkout;
    job.applicationDestination = 'direct';
  } else if (listingUrl) {
    job.sourceUrl = listingUrl;
    job.applicationUrl = listingUrl;
    job.applicationDestination = 'listing';
  }

  return job;
}
