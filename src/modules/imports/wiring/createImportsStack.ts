import type { IJobRepository } from '../../../platform/job-kernel/application/ports/IJobRepository.js';
import type { ILlmObjectGenerator } from '../../../platform/llm/application/ports/ILlmObjectGenerator.js';
import type { IJsonImportUploadStore } from '../application/ports/IJsonImportUploadStore.js';
import {
  LLM_BATCH_REPAIR_CONCURRENCY,
  LLM_BATCH_REPAIR_SIZE,
  LlmBatchRepairStep,
} from '../application/services/postImport/LlmBatchRepairStep.js';
import { PostImportJobRepairService } from '../application/services/postImport/PostImportJobRepairService.js';
import { ImportJobsFromJsonFile } from '../application/use-cases/ImportJobsFromJsonFile.js';
import { ImportJobsFromUrlFile } from '../application/use-cases/ImportJobsFromUrlFile.js';
import { SequelizeJsonImportUploadStore } from '../infrastructure/persistence/SequelizeJsonImportUploadStore.js';

export interface ImportsStack {
  importJobsFromUrlFile: ImportJobsFromUrlFile;
  importJobsFromJsonFile: ImportJobsFromJsonFile;
  jsonImportUploadStore: IJsonImportUploadStore;
}

export interface CreateImportsStackOptions {
  /** When set, JSON import runs LLM batch repair on improper entries. */
  llmObjectGenerator?: ILlmObjectGenerator | null;
  jsonImportUploadStore?: IJsonImportUploadStore;
  repairBatchSize?: number;
  repairConcurrency?: number;
}

// Wires URL/JSON import use cases; jobs are persisted via injected IJobRepository.
export function createImportsStack(
  jobRepository: IJobRepository,
  options: CreateImportsStackOptions = {}
): ImportsStack {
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
