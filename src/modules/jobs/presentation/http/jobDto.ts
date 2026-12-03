import type { Job } from '../../../../platform/job-kernel/domain/entities/Job.js';

export interface JobDto {
  id: string;
  source: string;
  title: string;
  company: string;
  status: string;
  location?: string;
  applicationUrl?: string;
  sourceUrl?: string;
  discoveredAt: string;
  updatedAt: string;
  postedAt?: string;
}

export function toJobDto(job: Job): JobDto {
  return {
    id: job.id,
    source: job.source,
    title: job.title,
    company: job.company,
    status: job.status,
    discoveredAt: job.discoveredAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    ...(job.location ? { location: job.location } : {}),
    ...(job.applicationUrl ? { applicationUrl: job.applicationUrl } : {}),
    ...(job.sourceUrl ? { sourceUrl: job.sourceUrl } : {}),
    ...(job.postedAt ? { postedAt: job.postedAt.toISOString() } : {}),
  };
}
