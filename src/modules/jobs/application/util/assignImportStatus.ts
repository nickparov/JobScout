import type { DiscoveredJob } from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';

/** Prefer PENDING when an apply URL exists; otherwise leave as DISCOVERED. */
export function assignImportStatus(job: DiscoveredJob): JobStatus {
  return job.applicationUrl ? JobStatus.PENDING : JobStatus.DISCOVERED;
}
