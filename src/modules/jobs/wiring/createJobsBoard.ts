import type { IJobRepository } from '../../../platform/job-kernel/application/ports/IJobRepository.js';
import type { ILlmObjectGenerator } from '../../../platform/llm/application/ports/ILlmObjectGenerator.js';
import { BatchJobActions } from '../application/use-cases/BatchJobActions.js';
import { DeleteJob } from '../application/use-cases/DeleteJob.js';
import { ImportJobsFromJsonFile } from '../application/use-cases/ImportJobsFromJsonFile.js';
import { ImportJobsFromUrlFile } from '../application/use-cases/ImportJobsFromUrlFile.js';
import { ListJobs } from '../application/use-cases/ListJobs.js';
import { MarkJobApplied } from '../application/use-cases/MarkJobApplied.js';
import { UnmarkJobPending } from '../application/use-cases/UnmarkJobPending.js';
import type { IJsonImportUploadStore } from '../application/ports/IJsonImportUploadStore.js';
import {
  LLM_BATCH_REPAIR_CONCURRENCY,
  LLM_BATCH_REPAIR_SIZE,
  LlmBatchRepairStep,
} from '../application/services/postImport/LlmBatchRepairStep.js';
import { PostImportJobRepairService } from '../application/services/postImport/PostImportJobRepairService.js';
import { SequelizeJsonImportUploadStore } from '../infrastructure/persistence/SequelizeJsonImportUploadStore.js';

export interface JobsBoard {
  listJobs: ListJobs;
  deleteJob: DeleteJob;
  markJobApplied: MarkJobApplied;
  unmarkJobPending: UnmarkJobPending;
  batchJobActions: BatchJobActions;
  importJobsFromUrlFile: ImportJobsFromUrlFile;
  importJobsFromJsonFile: ImportJobsFromJsonFile;
  jsonImportUploadStore: IJsonImportUploadStore;
}

export interface CreateJobsBoardOptions {
  /** When set, JSON import runs LLM batch repair on improper entries. */
  llmObjectGenerator?: ILlmObjectGenerator | null;
  jsonImportUploadStore?: IJsonImportUploadStore;
  repairBatchSize?: number;
  repairConcurrency?: number;
}

export function createJobsBoard(
  jobRepository: IJobRepository,
  options: CreateJobsBoardOptions = {}
): JobsBoard {
  const repairBatchSize = options.repairBatchSize ?? LLM_BATCH_REPAIR_SIZE;
  const repairConcurrency =
    options.repairConcurrency ?? LLM_BATCH_REPAIR_CONCURRENCY;
  const jsonImportUploadStore =
    options.jsonImportUploadStore ?? new SequelizeJsonImportUploadStore();

  const postImportRepair = options.llmObjectGenerator
    ? new PostImportJobRepairService([
        new LlmBatchRepairStep(
          options.llmObjectGenerator,
          repairBatchSize,
          repairConcurrency
        ),
      ])
    : new PostImportJobRepairService();

  return {
    listJobs: new ListJobs(jobRepository),
    deleteJob: new DeleteJob(jobRepository),
    markJobApplied: new MarkJobApplied(jobRepository),
    unmarkJobPending: new UnmarkJobPending(jobRepository),
    batchJobActions: new BatchJobActions(jobRepository),
    importJobsFromUrlFile: new ImportJobsFromUrlFile(jobRepository),
    importJobsFromJsonFile: new ImportJobsFromJsonFile(
      jobRepository,
      postImportRepair,
      jsonImportUploadStore,
      repairBatchSize,
      repairConcurrency
    ),
    jsonImportUploadStore,
  };
}
