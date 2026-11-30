import { resolve } from 'node:path';
import type { Environment } from './config/environment.js';
import { loadEnvironment } from './config/environment.js';
import { jobSearchConfig } from './config/jobSearch.config.js';
import type { JobSearchCriteria } from './domain/types/JobSearchCriteria.js';
import { JobDeduplicationService } from './application/services/JobDeduplicationService.js';
import { JobDiscoveryService } from './application/services/JobDiscoveryService.js';
import { JobFilteringService } from './application/services/JobFilteringService.js';
import { DiscoverJobs } from './application/use-cases/DiscoverJobs.js';
import { AutoApplySimplifyJobs } from './application/use-cases/AutoApplySimplifyJobs.js';
import { ImportJobsFromUrlFile } from './application/use-cases/ImportJobsFromUrlFile.js';
import type { IJobRepository } from './application/ports/IJobRepository.js';
import type { IJobDiscoveryAdapter } from './application/ports/IJobDiscoveryAdapter.js';
import { SimplifyAutoApplyAdapter } from './infrastructure/simplify/SimplifyAutoApplyAdapter.js';
import { SimplifyToolRegistry } from './infrastructure/simplify/SimplifyToolRegistry.js';
import { McpClient } from './infrastructure/mcp/McpClient.js';
import { SimplifyOAuthProvider } from './infrastructure/mcp/auth/OAuthProvider.js';
import { InMemoryJobRepository } from './infrastructure/persistence/InMemoryJobRepository.js';
import { openDatabase } from './infrastructure/persistence/sqlite/database.js';
import { SQLiteJobRepository } from './infrastructure/persistence/sqlite/SQLiteJobRepository.js';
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
import { loadCareerProfile } from './infrastructure/career/loadCareerProfile.js';
import { createAgentDiscoveryStack } from './infrastructure/agents/job-discovery/createAgentDiscoveryStack.js';
import type { DiscoverJobsWithAgent } from './application/use-cases/DiscoverJobsWithAgent.js';

export interface AppContext {
  env: Environment;
  criteria: JobSearchCriteria;
  authProvider: SimplifyOAuthProvider;
  mcpClient: McpClient;
  toolRegistry: SimplifyToolRegistry;
  autoApplyAdapter: SimplifyAutoApplyAdapter;
  repository: IJobRepository;
  discoverJobs: DiscoverJobs;
  discoverJobsWithAgent: DiscoverJobsWithAgent | null;
  careerProfile: string;
  discoveryService: JobDiscoveryService;
  discoveryAdapters: IJobDiscoveryAdapter[];
  autoApplySimplifyJobs: AutoApplySimplifyJobs;
  importJobsFromUrlFile: ImportJobsFromUrlFile;
}

export function createApp(envOverrides: Record<string, string | undefined> = {}): AppContext {
  const env = loadEnvironment(envOverrides);
  const criteria: JobSearchCriteria = {
    ...jobSearchConfig,
    maxResults: env.MAX_RESULTS,
    mcpMinDelayMs: env.MCP_MIN_DELAY_MS,
    mcpMaxDelayMs: env.MCP_MAX_DELAY_MS,
  };

  const authProvider = new SimplifyOAuthProvider({
    callbackPort: env.OAUTH_CALLBACK_PORT,
    callbackPath: env.OAUTH_CALLBACK_PATH,
    ...(env.OAUTH_CLIENT_METADATA_URL
      ? { clientMetadataUrl: env.OAUTH_CLIENT_METADATA_URL }
      : {}),
    ...(env.OAUTH_CLIENT_ID ? { staticClientId: env.OAUTH_CLIENT_ID } : {}),
    ...(env.OAUTH_CLIENT_SECRET ? { staticClientSecret: env.OAUTH_CLIENT_SECRET } : {}),
  });

  const mcpClient = new McpClient({
    serverUrl: env.SIMPLIFY_MCP_URL,
    authProvider,
    requestTimeoutMs: env.MCP_REQUEST_TIMEOUT_MS,
  });

  const toolRegistry = new SimplifyToolRegistry();
  const autoApplyAdapter = new SimplifyAutoApplyAdapter(mcpClient, toolRegistry);

  const sqliteDb =
    env.JOB_REPO === 'sqlite' ? openDatabase(env.SQLITE_PATH) : null;

  const repository: IJobRepository = sqliteDb
    ? new SQLiteJobRepository(sqliteDb)
    : new InMemoryJobRepository();

  const registry = new JsonCompanyBoardRegistry(resolve(env.COMPANY_BOARDS_PATH));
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

  const filteringService = new JobFilteringService();
  const deduplicationService = new JobDeduplicationService();
  const discoveryService = new JobDiscoveryService(
    discoveryAdapters,
    repository,
    filteringService,
    deduplicationService
  );
  const discoverJobs = new DiscoverJobs(discoveryService);
  const autoApplySimplifyJobs = new AutoApplySimplifyJobs(autoApplyAdapter, repository);
  const importJobsFromUrlFile = new ImportJobsFromUrlFile(repository);
  const careerProfile = loadCareerProfile(resolve(env.CAREER_DESCRIPTION_PATH));

  const discoverJobsWithAgent =
    env.OPENAI_API_KEY
      ? createAgentDiscoveryStack({
          apiKey: env.OPENAI_API_KEY,
          model: env.OPENAI_MODEL,
          adapters: discoveryAdapters,
          repository,
          httpTimeoutMs: httpTimeout,
        })
      : null;

  return {
    env,
    criteria,
    authProvider,
    mcpClient,
    toolRegistry,
    autoApplyAdapter,
    repository,
    discoverJobs,
    discoverJobsWithAgent,
    careerProfile,
    discoveryService,
    discoveryAdapters,
    autoApplySimplifyJobs,
    importJobsFromUrlFile,
  };
}
