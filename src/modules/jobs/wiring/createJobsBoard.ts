import type { IJobRepository } from '../../../platform/job-kernel/application/ports/IJobRepository.js';
import { BatchJobActions } from '../application/use-cases/BatchJobActions.js';
import { DeleteJob } from '../application/use-cases/DeleteJob.js';
import { ImportJobsFromJsonFile } from '../application/use-cases/ImportJobsFromJsonFile.js';
import { ImportJobsFromUrlFile } from '../application/use-cases/ImportJobsFromUrlFile.js';
import { ListJobs } from '../application/use-cases/ListJobs.js';
import { MarkJobApplied } from '../application/use-cases/MarkJobApplied.js';
import { UnmarkJobPending } from '../application/use-cases/UnmarkJobPending.js';

export interface JobsBoard {
  listJobs: ListJobs;
  deleteJob: DeleteJob;
  markJobApplied: MarkJobApplied;
  unmarkJobPending: UnmarkJobPending;
  batchJobActions: BatchJobActions;
  importJobsFromUrlFile: ImportJobsFromUrlFile;
  importJobsFromJsonFile: ImportJobsFromJsonFile;
}

export function createJobsBoard(jobRepository: IJobRepository): JobsBoard {
  return {
    listJobs: new ListJobs(jobRepository),
    deleteJob: new DeleteJob(jobRepository),
    markJobApplied: new MarkJobApplied(jobRepository),
    unmarkJobPending: new UnmarkJobPending(jobRepository),
    batchJobActions: new BatchJobActions(jobRepository),
    importJobsFromUrlFile: new ImportJobsFromUrlFile(jobRepository),
    importJobsFromJsonFile: new ImportJobsFromJsonFile(jobRepository),
  };
}
