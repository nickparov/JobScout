import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface RipplingLocationDto {
  name?: string;
  city?: string;
  state?: string;
  country?: string;
  workplaceType?: string;
}

export interface RipplingJobDto {
  id?: string;
  name?: string;
  url?: string;
  department?: { name?: string; displayName?: string };
  locations?: RipplingLocationDto[];
}

function formatLocation(locations: RipplingLocationDto[] | undefined): string | undefined {
  if (!locations?.length) return undefined;
  const parts = locations
    .map((loc) => loc.name || [loc.city, loc.state, loc.country].filter(Boolean).join(', '))
    .filter(Boolean);
  return parts.length ? parts.join('; ') : undefined;
}

function workplaceHint(locations: RipplingLocationDto[] | undefined): string | undefined {
  if (!locations?.length) return undefined;
  return locations.map((loc) => loc.workplaceType).filter(Boolean).join(' ');
}

export function mapRipplingJob(
  dto: RipplingJobDto,
  employerName: string
): DiscoveredJob | null {
  if (!dto.id || !dto.name) return null;

  const location = formatLocation(dto.locations);
  const hint = workplaceHint(dto.locations);
  const workplaceType = inferWorkplaceType({
    ...(location !== undefined ? { locationText: location } : {}),
    workplaceHint: hint,
    isRemote: hint?.toUpperCase().includes('REMOTE'),
  });

  const applicationUrl =
    dto.url && /^https?:\/\//i.test(dto.url) ? dto.url : undefined;

  const job: DiscoveredJob = {
    source: JobSource.RIPPLING,
    externalId: dto.id,
    title: dto.name,
    company: employerName,
  };
  if (location) job.location = location;
  if (workplaceType) job.workplaceType = workplaceType;
  if (applicationUrl) {
    job.sourceUrl = applicationUrl;
    job.applicationUrl = applicationUrl;
    job.applicationDestination = 'direct';
  }
  return job;
}
