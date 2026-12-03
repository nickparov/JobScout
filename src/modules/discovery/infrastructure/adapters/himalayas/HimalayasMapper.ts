import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface HimalayasJobDto {
  title?: string;
  companyName?: string;
  companySlug?: string;
  guid?: string;
  applicationLink?: string;
  excerpt?: string;
  employmentType?: string;
  locationRestrictions?: string[];
  pubDate?: number | string;
  minSalary?: number | null;
  maxSalary?: number | null;
  currency?: string | null;
}

export function mapHimalayasJob(dto: HimalayasJobDto): DiscoveredJob | null {
  if (!dto.title || !dto.companyName) return null;
  const location = dto.locationRestrictions?.join('; ');
  const applicationUrl = dto.applicationLink;
  const externalId =
    dto.guid ||
    (applicationUrl ? applicationUrl : `${dto.companySlug ?? dto.companyName}:${dto.title}`);
  const workplaceType = inferWorkplaceType({
    ...(location !== undefined ? { locationText: location } : {}),
    isRemote: true,
    workplaceHint: 'remote',
  });

  return {
    source: JobSource.HIMALAYAS,
    externalId,
    title: dto.title,
    company: dto.companyName,
    ...(location ? { location } : {}),
    ...(workplaceType ? { workplaceType } : {}),
    ...(dto.employmentType ? { employmentType: dto.employmentType } : {}),
    ...(typeof dto.minSalary === 'number' ? { salaryMin: dto.minSalary } : {}),
    ...(typeof dto.maxSalary === 'number' ? { salaryMax: dto.maxSalary } : {}),
    ...(dto.currency ? { salaryCurrency: dto.currency } : {}),
    ...(applicationUrl
      ? {
          sourceUrl: applicationUrl,
          applicationUrl,
          applicationDestination: 'direct' as const,
        }
      : {}),
    ...(dto.pubDate
      ? {
          postedAt: new Date(
            typeof dto.pubDate === 'number' ? dto.pubDate * 1000 : dto.pubDate
          ),
        }
      : {}),
  };
}
