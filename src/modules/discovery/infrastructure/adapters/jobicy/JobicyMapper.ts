import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface JobicyJobDto {
  id?: number | string;
  url?: string;
  jobTitle?: string;
  companyName?: string;
  jobGeo?: string;
  jobType?: string[] | string;
  jobLevel?: string;
  pubDate?: string;
}

export function mapJobicyJob(dto: JobicyJobDto): DiscoveredJob | null {
  if (!dto.id || !dto.jobTitle || !dto.companyName) return null;
  const location = dto.jobGeo;
  const employmentType = Array.isArray(dto.jobType) ? dto.jobType.join(', ') : dto.jobType;
  const applicationUrl = dto.url;
  const workplaceType = inferWorkplaceType({
    ...(location !== undefined ? { locationText: location } : {}),
    isRemote: true,
    workplaceHint: 'remote',
  });

  return {
    source: JobSource.JOBICY,
    externalId: String(dto.id),
    title: dto.jobTitle,
    company: dto.companyName,
    ...(location ? { location } : {}),
    ...(workplaceType ? { workplaceType } : {}),
    ...(employmentType ? { employmentType } : {}),
    ...(applicationUrl
      ? {
          sourceUrl: applicationUrl,
          applicationUrl,
          applicationDestination: 'listing' as const,
        }
      : {}),
    ...(dto.pubDate ? { postedAt: new Date(dto.pubDate) } : {}),
  };
}
