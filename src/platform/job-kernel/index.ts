/** Shared job contract used by jobs, discovery, stats, and autoApply. */
export type {
  ApplicationDestination,
  DiscoveredJob,
  Job,
  SponsorshipStatus,
  WorkplaceType,
} from './domain/entities/Job.js';
export { JobSource } from './domain/enums/JobSource.js';
export { JobStatus } from './domain/enums/JobStatus.js';
export type {
  IJobRepository,
  JobListPageQuery,
  JobListPageResult,
  JobListSortBy,
  JobListSortDir,
  JobUpdateFields,
} from './application/ports/IJobRepository.js';
export { JobDeduplicationService } from './application/services/JobDeduplicationService.js';
export {
  computeJobStats,
  dayKey,
  filterJobsForLocalDay,
  groupJobsByDay,
  type JobsByDay,
} from './util/groupJobsByDay.js';
