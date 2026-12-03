import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import { inferWorkplaceType } from '../../utils/workplace.js';

export interface WorkdayJobPostingDto {
  title?: string;
  externalPath?: string;
  locationsText?: string;
  postedOn?: string;
  bulletFields?: string[];
}

export interface WorkdayJobDetailInfo {
  id?: string;
  title?: string;
  jobReqId?: string;
  externalUrl?: string;
  location?: string;
  postedOn?: string;
  timeType?: string;
}

export function workdayExternalId(
  dto: WorkdayJobPostingDto,
  tenant: string
): string | null {
  const req =
    dto.bulletFields?.find((entry) => /^[A-Z]{1,5}\d+$/i.test(entry.trim())) ??
    dto.bulletFields?.[0];
  if (req) return `${tenant}:${req.trim()}`;
  if (dto.externalPath) return `${tenant}:${dto.externalPath}`;
  return null;
}

export function mapWorkdayJob(input: {
  dto: WorkdayJobPostingDto;
  employerName: string;
  tenant: string;
  host: string;
  careerSite: string;
  detail?: WorkdayJobDetailInfo | undefined;
}): DiscoveredJob | null {
  const title = input.detail?.title ?? input.dto.title;
  if (!title) return null;

  const externalId =
    (input.detail?.jobReqId
      ? `${input.tenant}:${input.detail.jobReqId}`
      : null) ?? workdayExternalId(input.dto, input.tenant);
  if (!externalId) return null;

  const location = input.detail?.location ?? input.dto.locationsText;
  const workplaceType = inferWorkplaceType({
    ...(location !== undefined ? { locationText: location } : {}),
  });

  const applicationUrl =
    input.detail?.externalUrl ??
    (input.dto.externalPath
      ? `https://${input.host}/${input.careerSite}${input.dto.externalPath}`
      : undefined);

  const postedRaw = input.detail?.postedOn ?? input.dto.postedOn;
  let postedAt: Date | undefined;
  if (postedRaw) {
    const parsed = new Date(postedRaw);
    if (!Number.isNaN(parsed.getTime())) postedAt = parsed;
  }

  const job: DiscoveredJob = {
    source: JobSource.WORKDAY,
    externalId,
    title,
    company: input.employerName,
  };
  if (location) job.location = location;
  if (workplaceType) job.workplaceType = workplaceType;
  if (input.detail?.timeType) job.employmentType = input.detail.timeType;
  if (input.detail?.jobReqId) {
    job.employerRequisitionId = `${input.tenant}:${input.detail.jobReqId}`;
  }
  if (applicationUrl) {
    job.sourceUrl = applicationUrl;
    job.applicationUrl = applicationUrl;
    job.applicationDestination = 'direct';
  }
  if (postedAt) job.postedAt = postedAt;
  return job;
}
