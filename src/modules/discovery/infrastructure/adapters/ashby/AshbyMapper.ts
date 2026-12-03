import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface AshbyJobDto {
  id: string;
  title: string;
  location?: string;
  secondaryLocations?: Array<{ location?: string } | string>;
  publishedAt?: string;
  isRemote?: boolean;
  workplaceType?: string;
  employmentType?: string;
  jobUrl?: string;
  applyUrl?: string;
}

export function mapAshbyJob(dto: AshbyJobDto, employerName: string): DiscoveredJob {
  const secondary = (dto.secondaryLocations ?? [])
    .map((entry) => (typeof entry === 'string' ? entry : entry.location))
    .filter((v): v is string => Boolean(v));
  const location = [dto.location, ...secondary].filter(Boolean).join('; ') || undefined;
  const workplaceType = inferWorkplaceType({
    ...(location !== undefined ? { locationText: location } : {}),
    ...(dto.isRemote !== undefined ? { isRemote: dto.isRemote } : {}),
    ...(dto.workplaceType !== undefined ? { workplaceHint: dto.workplaceType } : {}),
  });
  const applicationUrl = dto.applyUrl || dto.jobUrl;
  const sourceUrl = dto.jobUrl || dto.applyUrl;

  return {
    source: JobSource.ASHBY,
    externalId: dto.id,
    title: dto.title,
    company: employerName,
    ...(location ? { location } : {}),
    ...(workplaceType ? { workplaceType } : {}),
    ...(dto.employmentType ? { employmentType: dto.employmentType } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(applicationUrl
      ? {
          applicationUrl,
          applicationDestination: 'direct' as const,
        }
      : {}),
    ...(dto.publishedAt ? { postedAt: new Date(dto.publishedAt) } : {}),
  };
}
