import type { Express } from 'express';
import type { Sequelize } from 'sequelize';
import { initSequelizeModels } from './initSequelizeModels.js';
import { createAiStack } from './modules/ai/wiring/createAiStack.js';
import { createAiRouter, aiErrorHandler } from './modules/ai/presentation/http/aiRouter.js';
import type { GenerateCoverLetter } from './modules/ai/application/use-cases/GenerateCoverLetter.js';
import type { GenerateWelcomeShortMessage } from './modules/ai/application/use-cases/GenerateWelcomeShortMessage.js';
import { jobSearchConfig } from './modules/discovery/config/jobSearch.config.js';
import type { JobSearchCriteria } from './modules/discovery/domain/types/JobSearchCriteria.js';
import type { DiscoverJobs } from './modules/discovery/application/use-cases/DiscoverJobs.js';
import { DiscoverRunRegistry } from './modules/discovery/infrastructure/runs/DiscoverRunRegistry.js';
import { createDiscoversRouter } from './modules/discovery/presentation/http/discoversRouter.js';
import { createDiscoveryStack } from './modules/discovery/wiring/createDiscoveryStack.js';
import type { ImportJobsFromJsonFile } from './modules/imports/application/use-cases/ImportJobsFromJsonFile.js';
import type { ImportJobsFromUrlFile } from './modules/imports/application/use-cases/ImportJobsFromUrlFile.js';
import {
  createImportsRouter,
  importsErrorHandler,
} from './modules/imports/presentation/http/importsRouter.js';
import { createImportsStack } from './modules/imports/wiring/createImportsStack.js';
import type { AddExternalSubmissions } from './modules/stats/application/use-cases/AddExternalSubmissions.js';
import type { DecreaseExternalSubmissions } from './modules/stats/application/use-cases/DecreaseExternalSubmissions.js';
import type { GetSubmittedPeriodStats } from './modules/stats/application/use-cases/GetSubmittedPeriodStats.js';
import type { GetSubmittedWeeklyStats } from './modules/stats/application/use-cases/GetSubmittedWeeklyStats.js';
import { createStatsRouter } from './modules/stats/presentation/http/statsRouter.js';
import { createStatsStack } from './modules/stats/wiring/createStatsStack.js';
import type { BatchJobActions } from './modules/jobs/application/use-cases/BatchJobActions.js';
import type { DeleteJob } from './modules/jobs/application/use-cases/DeleteJob.js';
import type { ListJobs } from './modules/jobs/application/use-cases/ListJobs.js';
import type { MarkJobApplied } from './modules/jobs/application/use-cases/MarkJobApplied.js';
import type { UnmarkJobPending } from './modules/jobs/application/use-cases/UnmarkJobPending.js';
import { SequelizeJobRepository } from './modules/jobs/infrastructure/persistence/SequelizeJobRepository.js';
import { createJobsRouter, jobsErrorHandler } from './modules/jobs/presentation/http/jobsRouter.js';
import { createJobsBoard } from './modules/jobs/wiring/createJobsBoard.js';
import type { Environment } from './platform/config/environment.js';
import { loadEnvironment } from './platform/config/environment.js';
import { createHttpApp } from './platform/http/createHttpApp.js';
import type { IJobRepository } from './platform/job-kernel/application/ports/IJobRepository.js';
import { VercelAiOpenAiAdapter } from './platform/llm/infrastructure/VercelAiOpenAiAdapter.js';
import { openSequelize } from './platform/persistence/sequelize.js';

export interface ApiContext {
  env: Environment;
  sequelize: Sequelize;
  repository: IJobRepository;
  listJobs: ListJobs;
  deleteJob: DeleteJob;
  markJobApplied: MarkJobApplied;
  unmarkJobPending: UnmarkJobPending;
  batchJobActions: BatchJobActions;
  importJobsFromUrlFile: ImportJobsFromUrlFile;
  importJobsFromJsonFile: ImportJobsFromJsonFile;
  getSubmittedPeriodStats: GetSubmittedPeriodStats;
  getSubmittedWeeklyStats: GetSubmittedWeeklyStats;
  addExternalSubmissions: AddExternalSubmissions;
  decreaseExternalSubmissions: DecreaseExternalSubmissions;
  discoverJobs: DiscoverJobs;
  discoverRuns: DiscoverRunRegistry;
  generateCoverLetter: GenerateCoverLetter | null;
  generateWelcomeShortMessage: GenerateWelcomeShortMessage | null;
  app: Express;
}

export async function createApiApp(
  envOverrides: Record<string, string | undefined> = {}
): Promise<ApiContext> {
  const env = loadEnvironment(envOverrides);
  const sequelize = await openSequelize(env.SQLITE_PATH, {
    initModels: initSequelizeModels,
  });
  const repository = new SequelizeJobRepository();

  const criteria: JobSearchCriteria = {
    ...jobSearchConfig,
    maxResults: env.MAX_RESULTS,
    mcpMinDelayMs: env.MCP_MIN_DELAY_MS,
    mcpMaxDelayMs: env.MCP_MAX_DELAY_MS,
  };

  const discovery = createDiscoveryStack({
    companyBoardsPath: env.COMPANY_BOARDS_PATH,
    httpTimeoutMs: env.DISCOVERY_HTTP_TIMEOUT_MS,
    jobRepository: repository,
    logBoardSummary: true,
  });

  const llmAdapter = env.OPENAI_API_KEY
    ? new VercelAiOpenAiAdapter({
        apiKey: env.OPENAI_API_KEY,
        model: env.OPENAI_MODEL,
      })
    : null;

  const jobsBoard = createJobsBoard(repository);
  const imports = createImportsStack(repository, {
    llmObjectGenerator: llmAdapter,
  });
  const stats = createStatsStack(repository);
  const ai = createAiStack({
    openaiApiKey: env.OPENAI_API_KEY,
    openaiModel: env.OPENAI_MODEL,
    careerDescriptionPath: env.CAREER_DESCRIPTION_PATH,
    llm: llmAdapter,
  });

  const discoverRuns = new DiscoverRunRegistry(sequelize);

  const app = createHttpApp({
    corsOrigin: env.CORS_ORIGIN,
    routes: [
      {
        path: '/api/jobs',
        router: createJobsRouter({
          listJobs: jobsBoard.listJobs,
          deleteJob: jobsBoard.deleteJob,
          markJobApplied: jobsBoard.markJobApplied,
          unmarkJobPending: jobsBoard.unmarkJobPending,
          batchJobActions: jobsBoard.batchJobActions,
        }),
      },
      {
        path: '/api/imports',
        router: createImportsRouter({
          importJobsFromUrlFile: imports.importJobsFromUrlFile,
          importJobsFromJsonFile: imports.importJobsFromJsonFile,
          jsonImportUploadStore: imports.jsonImportUploadStore,
        }),
      },
      {
        path: '/api/stats',
        router: createStatsRouter({
          getSubmittedPeriodStats: stats.getSubmittedPeriodStats,
          getSubmittedWeeklyStats: stats.getSubmittedWeeklyStats,
          addExternalSubmissions: stats.addExternalSubmissions,
          decreaseExternalSubmissions: stats.decreaseExternalSubmissions,
        }),
      },
      {
        path: '/api/discovers',
        router: createDiscoversRouter({
          discoverRuns,
          discoverJobs: discovery.discoverJobs,
          baseCriteria: criteria,
          adapterConcurrency: env.DISCOVERY_ADAPTER_CONCURRENCY,
        }),
      },
      {
        path: '/api/ai',
        router: createAiRouter({
          generateCoverLetter: ai.generateCoverLetter,
          generateWelcomeShortMessage: ai.generateWelcomeShortMessage,
          llmConfigured: ai.llmConfigured,
        }),
      },
    ],
    errorHandlers: [jobsErrorHandler, importsErrorHandler, aiErrorHandler],
  });

  return {
    env,
    sequelize,
    repository,
    ...jobsBoard,
    importJobsFromUrlFile: imports.importJobsFromUrlFile,
    importJobsFromJsonFile: imports.importJobsFromJsonFile,
    getSubmittedPeriodStats: stats.getSubmittedPeriodStats,
    getSubmittedWeeklyStats: stats.getSubmittedWeeklyStats,
    addExternalSubmissions: stats.addExternalSubmissions,
    decreaseExternalSubmissions: stats.decreaseExternalSubmissions,
    discoverJobs: discovery.discoverJobs,
    discoverRuns,
    generateCoverLetter: ai.generateCoverLetter,
    generateWelcomeShortMessage: ai.generateWelcomeShortMessage,
    app,
  };
}
