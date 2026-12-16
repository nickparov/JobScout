import type { DiscoveredJob, Job } from '../../domain/entities/Job.js';
import type { JobStatus } from '../../domain/enums/JobStatus.js';

export type JobListSortBy = 'status' | 'discoveredAt';
export type JobListSortDir = 'asc' | 'desc';

export interface JobListPageQuery {
  statuses: JobStatus[];
  sortBy: JobListSortBy;
  sortDir: JobListSortDir;
  limit: number;
  offset: number;
  /** Case-insensitive substring across title/company/location/source/applicationUrl. */
  q?: string;
}

export interface JobListPageResult {
  items: Job[];
  total: number;
}

/** Mutable Job fields for bulk/partial updates; id and timestamps stay repo-owned. */
export type JobUpdateFields = Partial<
  Omit<Job, 'id' | 'discoveredAt' | 'updatedAt'>
>;

export interface IJobRepository {
  upsertDiscoveredJob(
    job: DiscoveredJob,
    options?: { preferredStatus?: JobStatus }
  ): Promise<{
    job: Job;
    inserted: boolean;
  }>;

  findByStatus(status: JobStatus): Promise<Job[]>;

  /** SUBMITTED jobs whose updatedAt is in [from, toExclusive). */
  findSubmittedJobsBetween(from: Date, toExclusive: Date): Promise<Job[]>;

  findById(id: string): Promise<Job | null>;

  /** Jobs that exist for the given ids; missing ids are omitted. */
  findByIds(ids: string[]): Promise<Job[]>;

  findByApplicationUrl(applicationUrl: string): Promise<Job | null>;

  updateStatus(id: string, status: JobStatus): Promise<void>;

  /**
   * Applies the same field patch to every matching id and returns the refreshed jobs.
   * Missing ids are omitted from the result.
   */
  updateByIds(ids: string[], fields: JobUpdateFields): Promise<Job[]>;

  listAll(): Promise<Job[]>;

  listPage(query: JobListPageQuery): Promise<JobListPageResult>;

  deleteById(id: string): Promise<boolean>;

  stats(): Promise<{
    total: number;
    byStatus: Record<string, number>;
    withApplicationUrl: number;
    withoutApplicationUrl: number;
  }>;
}
