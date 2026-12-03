import type { JobSource } from '../enums/JobSource.js';
import type { JobStatus } from '../enums/JobStatus.js';

export type WorkplaceType = 'REMOTE' | 'HYBRID' | 'ONSITE';

export type SponsorshipStatus = 'SUPPORTED' | 'NOT_SUPPORTED' | 'UNKNOWN';

export type ApplicationDestination = 'direct' | 'redirect' | 'listing';

export interface Job {
  id: string;
  source: JobSource;
  externalId?: string;
  employerRequisitionId?: string;

  title: string;
  company: string;
  location?: string;

  workplaceType?: WorkplaceType;

  employmentType?: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;

  sponsorshipStatus?: SponsorshipStatus;

  sourceUrl?: string;
  applicationUrl?: string;
  applicationDestination?: ApplicationDestination;

  postedAt?: Date;
  discoveredAt: Date;
  updatedAt: Date;

  status: JobStatus;
}

export type DiscoveredJob = Omit<
  Job,
  'id' | 'status' | 'discoveredAt' | 'updatedAt'
> & {
  /** Discovery-time flag; not persisted. */
  alreadyApplied?: boolean;
};
