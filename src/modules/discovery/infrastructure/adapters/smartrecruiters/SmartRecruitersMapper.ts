import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface SmartRecruitersPostingDto {
  id?: string;
  uuid?: string;
  name?: string;
  refNumber?: string;
  releasedDate?: string;
  company?: { identifier?: string; name?: string };
  location?: {
    city?: string;
    region?: string;
    country?: string;
    remote?: boolean;
    hybrid?: boolean;
    fullLocation?: string;
  };
  typeOfEmployment?: { label?: string };
}

export function mapSmartRecruitersPosting(
  dto: SmartRecruitersPostingDto,
  employerName: string,
  companyIdentifier: string
): DiscoveredJob | null {
  if (!dto.id || !dto.name) return null;
  const location = dto.location?.fullLocation;
  const workplaceHint = dto.location?.hybrid
    ? 'hybrid'
    : dto.location?.remote
      ? 'remote'
      : undefined;
  const workplaceType = inferWorkplaceType({
    ...(location !== undefined ? { locationText: location } : {}),
    isRemote: dto.location?.remote === true,
    ...(workplaceHint !== undefined ? { workplaceHint } : {}),
  });
  const applicationUrl = dto.uuid
    ? `https://jobs.smartrecruiters.com/${encodeURIComponent(companyIdentifier)}/${dto.uuid}`
    : undefined;

  return {
    source: JobSource.SMARTRECRUITERS,
    externalId: dto.id,
    title: dto.name,
    company: dto.company?.name?.trim() || employerName,
    ...(location ? { location } : {}),
    ...(workplaceType ? { workplaceType } : {}),
    ...(dto.typeOfEmployment?.label
      ? { employmentType: dto.typeOfEmployment.label }
      : {}),
    ...(dto.refNumber ? { employerRequisitionId: dto.refNumber } : {}),
    ...(applicationUrl
      ? {
          sourceUrl: applicationUrl,
          applicationUrl,
          applicationDestination: 'direct' as const,
        }
      : {}),
    ...(dto.releasedDate ? { postedAt: new Date(dto.releasedDate) } : {}),
  };
}
