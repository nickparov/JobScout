import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface GreenhouseJobDto {
  id: number | string;
  title: string;
  absolute_url?: string;
  company_name?: string;
  location?: { name?: string };
  first_published?: string;
  updated_at?: string;
  requisition_id?: string;
  internal_job_id?: number | string;
}

export function mapGreenhouseJob(
  dto: GreenhouseJobDto,
  employerName: string
): DiscoveredJob {
  const location = dto.location?.name;
  const applicationUrl = dto.absolute_url;
  const requisition =
    dto.requisition_id && dto.requisition_id !== 'See Opening ID'
      ? String(dto.requisition_id)
      : dto.internal_job_id !== undefined
        ? String(dto.internal_job_id)
        : undefined;
  const workplaceType = inferWorkplaceType({
    ...(location !== undefined ? { locationText: location } : {}),
  });

  return {
    source: JobSource.GREENHOUSE,
    externalId: String(dto.id),
    title: dto.title,
    company: dto.company_name?.trim() || employerName,
    ...(location ? { location } : {}),
    ...(workplaceType ? { workplaceType } : {}),
    ...(applicationUrl
      ? {
          sourceUrl: applicationUrl,
          applicationUrl,
          applicationDestination: 'direct' as const,
        }
      : {}),
    ...(requisition ? { employerRequisitionId: requisition } : {}),
    ...(dto.first_published
      ? { postedAt: new Date(dto.first_published) }
      : dto.updated_at
        ? { postedAt: new Date(dto.updated_at) }
        : {}),
  };
}
