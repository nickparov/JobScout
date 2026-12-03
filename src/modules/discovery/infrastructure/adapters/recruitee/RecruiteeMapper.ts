import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface RecruiteeOfferDto {
  id?: number | string;
  title?: string;
  slug?: string;
  careers_url?: string;
  apply_url?: string;
  location?: string;
  remote?: boolean;
  hybrid?: boolean;
  published_at?: string;
  status?: string;
  department?: string;
  company_name?: string;
}

export function mapRecruiteeOffer(
  dto: RecruiteeOfferDto,
  employerName: string,
  subdomain: string
): DiscoveredJob | null {
  if (!dto.id || !dto.title) return null;
  const applicationUrl =
    dto.apply_url ||
    dto.careers_url ||
    (dto.slug
      ? `https://${subdomain}.recruitee.com/o/${dto.slug}`
      : undefined);
  const workplaceHint = dto.hybrid ? 'hybrid' : dto.remote ? 'remote' : undefined;
  const workplaceType = inferWorkplaceType({
    ...(dto.location !== undefined ? { locationText: dto.location } : {}),
    isRemote: dto.remote === true,
    ...(workplaceHint !== undefined ? { workplaceHint } : {}),
  });

  return {
    source: JobSource.RECRUITEE,
    externalId: String(dto.id),
    title: dto.title,
    company: dto.company_name?.trim() || employerName,
    ...(dto.location ? { location: dto.location } : {}),
    ...(workplaceType ? { workplaceType } : {}),
    ...(applicationUrl
      ? {
          sourceUrl: applicationUrl,
          applicationUrl,
          applicationDestination: 'direct' as const,
        }
      : {}),
    ...(dto.published_at ? { postedAt: new Date(dto.published_at) } : {}),
  };
}
