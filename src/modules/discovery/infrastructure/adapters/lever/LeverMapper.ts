import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface LeverPostingDto {
  id: string;
  text: string;
  hostedUrl?: string;
  applyUrl?: string;
  createdAt?: number;
  workplaceType?: string;
  categories?: {
    location?: string;
    allLocations?: string[];
    commitment?: string;
  };
  country?: string;
}

export function mapLeverPosting(
  dto: LeverPostingDto,
  employerName: string
): DiscoveredJob {
  const location =
    dto.categories?.allLocations?.join('; ') ||
    dto.categories?.location ||
    dto.country;
  const applicationUrl = dto.applyUrl || dto.hostedUrl;
  const sourceUrl = dto.hostedUrl || dto.applyUrl;
  const workplaceType = inferWorkplaceType({
    ...(location !== undefined ? { locationText: location } : {}),
    ...(dto.workplaceType !== undefined ? { workplaceHint: dto.workplaceType } : {}),
  });

  return {
    source: JobSource.LEVER,
    externalId: dto.id,
    title: dto.text,
    company: employerName,
    ...(location ? { location } : {}),
    ...(workplaceType ? { workplaceType } : {}),
    ...(dto.categories?.commitment
      ? { employmentType: dto.categories.commitment }
      : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(applicationUrl
      ? {
          applicationUrl,
          applicationDestination: 'direct' as const,
        }
      : {}),
    ...(typeof dto.createdAt === 'number'
      ? { postedAt: new Date(dto.createdAt) }
      : {}),
  };
}
