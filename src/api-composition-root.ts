import { resolve } from 'node:path';
import type { Express } from 'express';
import type { Sequelize } from 'sequelize';
import type { Environment } from './config/environment.js';
import { loadEnvironment } from './config/environment.js';
import { jobSearchConfig } from './config/jobSearch.config.js';
import type { JobSearchCriteria } from './domain/types/JobSearchCriteria.js';
import type { IJobRepository } from './application/ports/IJobRepository.js';
import type { IJobDiscoveryAdapter } from './application/ports/IJobDiscoveryAdapter.js';
import type { ILlmTextGenerator } from './application/ports/ILlmTextGenerator.js';
import { JobDeduplicationService } from './application/services/JobDeduplicationService.js';
import { JobDiscoveryService } from './application/services/JobDiscoveryService.js';
import { JobFilteringService } from './application/services/JobFilteringService.js';
import { BatchJobActions } from './application/use-cases/BatchJobActions.js';
import { DeleteJob } from './application/use-cases/DeleteJob.js';
import { DiscoverJobs } from './application/use-cases/DiscoverJobs.js';
import type { DiscoverJobsWithAgent } from './application/use-cases/DiscoverJobsWithAgent.js';
import { GenerateCoverLetter } from './application/use-cases/GenerateCoverLetter.js';
import { GenerateWelcomeShortMessage } from './application/use-cases/GenerateWelcomeShortMessage.js';
import { GetSubmittedWeeklyStats } from './application/use-cases/GetSubmittedWeeklyStats.js';
import { ImportJobsFromUrlFile } from './application/use-cases/ImportJobsFromUrlFile.js';
import { ListJobs } from './application/use-cases/ListJobs.js';
import { MarkJobApplied } from './application/use-cases/MarkJobApplied.js';
import { UnmarkJobPending } from './application/use-cases/UnmarkJobPending.js';
import { loadCareerProfile } from './infrastructure/career/loadCareerProfile.js';
import { createAgentDiscoveryStack } from './infrastructure/agents/job-discovery/createAgentDiscoveryStack.js';
import { JsonCompanyBoardRegistry } from './infrastructure/discovery/CompanyBoardRegistry.js';
import { GreenhouseDiscoveryAdapter } from './infrastructure/discovery/greenhouse/GreenhouseDiscoveryAdapter.js';
import { LeverDiscoveryAdapter } from './infrastructure/discovery/lever/LeverDiscoveryAdapter.js';
import { AshbyDiscoveryAdapter } from './infrastructure/discovery/ashby/AshbyDiscoveryAdapter.js';
import { HimalayasDiscoveryAdapter } from './infrastructure/discovery/himalayas/HimalayasDiscoveryAdapter.js';
import { SmartRecruitersDiscoveryAdapter } from './infrastructure/discovery/smartrecruiters/SmartRecruitersDiscoveryAdapter.js';
import { RecruiteeDiscoveryAdapter } from './infrastructure/discovery/recruitee/RecruiteeDiscoveryAdapter.js';
import { JobicyDiscoveryAdapter } from './infrastructure/discovery/jobicy/JobicyDiscoveryAdapter.js';
import { WorkdayDiscoveryAdapter } from './infrastructure/discovery/workday/WorkdayDiscoveryAdapter.js';
import { WorkableDiscoveryAdapter } from './infrastructure/discovery/workable/WorkableDiscoveryAdapter.js';
import { RipplingDiscoveryAdapter } from './infrastructure/discovery/rippling/RipplingDiscoveryAdapter.js';
import { VercelAiOpenAiAdapter } from './infrastructure/llm/VercelAiOpenAiAdapter.js';
import { openDatabase } from './infrastructure/persistence/sqlite/database.js';
import { SequelizeJobRepository } from './infrastructure/persistence/sequelize/SequelizeJobRepository.js';
import { openSequelize } from './infrastructure/persistence/sequelize/sequelize.js';
import { DiscoverRunRegistry } from './infrastructure/runs/DiscoverRunRegistry.js';
import { createHttpApp } from './presentation/http/createHttpApp.js';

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
  getSubmittedWeeklyStats: GetSubmittedWeeklyStats;
  discoverJobs: DiscoverJobs;
  discoverJobsWithAgent: DiscoverJobsWithAgent | null;
  discoverRuns: DiscoverRunRegistry;
  generateCoverLetter: GenerateCoverLetter | null;
  generateWelcomeShortMessage: GenerateWelcomeShortMessage | null;
  app: Express;
}

export async function createApiApp(
  envOverrides: Record<string, string | undefined> = {}
): Promise<ApiContext> {
  const env = loadEnvironment(envOverrides);
  // better-sqlite3 owns migrations + discover_runs log persistence; Sequelize uses the same file.
  const sqliteDb = openDatabase(env.SQLITE_PATH);
  const sequelize = await openSequelize(env.SQLITE_PATH);
  const repository = new SequelizeJobRepository();

  const criteria: JobSearchCriteria = {
    ...jobSearchConfig,
    maxResults: env.MAX_RESULTS,
    mcpMinDelayMs: env.MCP_MIN_DELAY_MS,
    mcpMaxDelayMs: env.MCP_MAX_DELAY_MS,
  };

  const boardsPath = resolve(env.COMPANY_BOARDS_PATH);
  const registry = new JsonCompanyBoardRegistry(boardsPath);
  const activeBoards = registry.listAll().filter((b) => b.active);
  const boardsByAts = new Map<string, number>();
  for (const board of activeBoards) {
    boardsByAts.set(board.atsType, (boardsByAts.get(board.atsType) ?? 0) + 1);
  }
  console.log(
    `Company boards: path=${boardsPath} active=${activeBoards.length}` +
      (activeBoards.length === 0
        ? ' (adapters will return 0 candidates — check COMPANY_BOARDS_PATH)'
        : ` byAts=${[...boardsByAts.entries()].map(([k, v]) => `${k}:${v}`).join(',')}`)
  );
  const httpTimeout = env.DISCOVERY_HTTP_TIMEOUT_MS;
  const discoveryAdapters: IJobDiscoveryAdapter[] = [
    new GreenhouseDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new LeverDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new AshbyDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new HimalayasDiscoveryAdapter({ timeoutMs: httpTimeout }),
    new SmartRecruitersDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new RecruiteeDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new JobicyDiscoveryAdapter({ timeoutMs: httpTimeout }),
    new WorkdayDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new WorkableDiscoveryAdapter({ timeoutMs: httpTimeout }),
    new RipplingDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
  ];

  const discoveryService = new JobDiscoveryService(
    discoveryAdapters,
    repository,
    new JobFilteringService(),
    new JobDeduplicationService()
  );

  const listJobs = new ListJobs(repository);
  const deleteJob = new DeleteJob(repository);
  const markJobApplied = new MarkJobApplied(repository);
  const unmarkJobPending = new UnmarkJobPending(repository);
  const batchJobActions = new BatchJobActions(repository);
  const importJobsFromUrlFile = new ImportJobsFromUrlFile(repository);
  const getSubmittedWeeklyStats = new GetSubmittedWeeklyStats(repository);
  const discoverJobs = new DiscoverJobs(discoveryService);
  const discoverRuns = new DiscoverRunRegistry(sqliteDb);

  const careerProfile = loadCareerProfile(resolve(env.CAREER_DESCRIPTION_PATH));
  const llmConfigured = Boolean(env.OPENAI_API_KEY);
  let llm: ILlmTextGenerator | null = null;
  let generateCoverLetter: GenerateCoverLetter | null = null;
  let generateWelcomeShortMessage: GenerateWelcomeShortMessage | null = null;
  let discoverJobsWithAgent: DiscoverJobsWithAgent | null = null;

  if (env.OPENAI_API_KEY) {
    llm = new VercelAiOpenAiAdapter({
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_MODEL,
    });
    generateCoverLetter = new GenerateCoverLetter(llm, careerProfile);
    generateWelcomeShortMessage = new GenerateWelcomeShortMessage(
      llm,
      careerProfile
    );
    discoverJobsWithAgent = createAgentDiscoveryStack({
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_MODEL,
      adapters: discoveryAdapters,
      repository,
      httpTimeoutMs: httpTimeout,
    });
  }

  const app = createHttpApp({
    corsOrigin: env.CORS_ORIGIN,
    listJobs,
    deleteJob,
    markJobApplied,
    unmarkJobPending,
    batchJobActions,
    importJobsFromUrlFile,
    getSubmittedWeeklyStats,
    discoverRuns,
    discoverJobs,
    discoverJobsWithAgent,
    careerProfile,
    baseCriteria: criteria,
    adapterConcurrency: env.DISCOVERY_ADAPTER_CONCURRENCY,
    generateCoverLetter,
    generateWelcomeShortMessage,
    llmConfigured,
  });

  return {
    env,
    sequelize,
    repository,
    listJobs,
    deleteJob,
    markJobApplied,
    unmarkJobPending,
    batchJobActions,
    importJobsFromUrlFile,
    getSubmittedWeeklyStats,
    discoverJobs,
    discoverJobsWithAgent,
    discoverRuns,
    generateCoverLetter,
    generateWelcomeShortMessage,
    app,
  };
}
