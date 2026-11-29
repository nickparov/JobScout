import type { DiscoveredJob, Job } from '../../domain/entities/Job.js';
import type { JobStatus } from '../../domain/enums/JobStatus.js';

export interface IJobRepository {
  upsertDiscoveredJob(job: DiscoveredJob): Promise<{
    job: Job;
    inserted: boolean;
  }>;

  findByStatus(status: JobStatus): Promise<Job[]>;

  findById(id: string): Promise<Job | null>;

  findByApplicationUrl(applicationUrl: string): Promise<Job | null>;

  updateStatus(id: string, status: JobStatus): Promise<void>;

  listAll(): Promise<Job[]>;

  stats(): Promise<{
    total: number;
    byStatus: Record<string, number>;
    withApplicationUrl: number;
    withoutApplicationUrl: number;
  }>;
}
