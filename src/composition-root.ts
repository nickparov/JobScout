import { initSequelizeModels } from './initSequelizeModels.js';
import { autoApplySearchConfig } from './modules/autoApply/config/autoApplySearch.config.js';
import type { AutoApplySimplifyJobs } from './modules/autoApply/application/use-cases/AutoApplySimplifyJobs.js';
import type { AutoApplySearchCriteria } from './modules/autoApply/domain/types/AutoApplySearchCriteria.js';
import type { McpClient } from './modules/autoApply/infrastructure/mcp/McpClient.js';
import type { SimplifyOAuthProvider } from './modules/autoApply/infrastructure/mcp/auth/OAuthProvider.js';
import type { SimplifyAutoApplyAdapter } from './modules/autoApply/infrastructure/simplify/SimplifyAutoApplyAdapter.js';
import type { SimplifyToolRegistry } from './modules/autoApply/infrastructure/simplify/SimplifyToolRegistry.js';
import { createAutoApplyStack } from './modules/autoApply/wiring/createAutoApplyStack.js';
import { jobSearchConfig } from './modules/discovery/config/jobSearch.config.js';
import type { IJobDiscoveryAdapter } from './modules/discovery/application/ports/IJobDiscoveryAdapter.js';
import type { JobDiscoveryService } from './modules/discovery/application/services/JobDiscoveryService.js';
import type { DiscoverJobs } from './modules/discovery/application/use-cases/DiscoverJobs.js';
import type { JobSearchCriteria } from './modules/discovery/domain/types/JobSearchCriteria.js';
import { createDiscoveryStack } from './modules/discovery/wiring/createDiscoveryStack.js';
import type { ImportJobsFromJsonFile } from './modules/imports/application/use-cases/ImportJobsFromJsonFile.js';
import type { ImportJobsFromUrlFile } from './modules/imports/application/use-cases/ImportJobsFromUrlFile.js';
import { createImportsStack } from './modules/imports/wiring/createImportsStack.js';
import { createJobRepository } from './modules/jobs/wiring/createJobRepository.js';
import type { Environment } from './platform/config/environment.js';
import { loadEnvironment } from './platform/config/environment.js';
import type { IJobRepository } from './platform/job-kernel/application/ports/IJobRepository.js';
import { VercelAiOpenAiAdapter } from './platform/llm/infrastructure/VercelAiOpenAiAdapter.js';

export interface AppContext {
  env: Environment;
  /** Discover CLI / multi-source discovery criteria. */
  criteria: JobSearchCriteria;
  /** Autopilot (`jobs:auto-apply`) criteria — separate from discover. */
  autoApplyCriteria: AutoApplySearchCriteria;
  authProvider: SimplifyOAuthProvider;
  mcpClient: McpClient;
  toolRegistry: SimplifyToolRegistry;
  autoApplyAdapter: SimplifyAutoApplyAdapter;
  repository: IJobRepository;
  discoverJobs: DiscoverJobs;
  discoveryService: JobDiscoveryService;
  discoveryAdapters: IJobDiscoveryAdapter[];
  autoApplySimplifyJobs: AutoApplySimplifyJobs;
  importJobsFromUrlFile: ImportJobsFromUrlFile;
  importJobsFromJsonFile: ImportJobsFromJsonFile;
}

export async function createApp(
  envOverrides: Record<string, string | undefined> = {}
): Promise<AppContext> {
  const env = loadEnvironment(envOverrides);
  const criteria: JobSearchCriteria = {
    ...jobSearchConfig,
    maxResults: env.MAX_RESULTS,
    mcpMinDelayMs: env.MCP_MIN_DELAY_MS,
    mcpMaxDelayMs: env.MCP_MAX_DELAY_MS,
  };
  const autoApplyCriteria: AutoApplySearchCriteria = {
    ...autoApplySearchConfig,
    mcpMinDelayMs: env.MCP_MIN_DELAY_MS,
    mcpMaxDelayMs: env.MCP_MAX_DELAY_MS,
  };

  const repository = await createJobRepository({
    jobRepo: env.JOB_REPO,
    sqlitePath: env.SQLITE_PATH,
    initModels: initSequelizeModels,
  });

  const discovery = createDiscoveryStack({
    companyBoardsPath: env.COMPANY_BOARDS_PATH,
    httpTimeoutMs: env.DISCOVERY_HTTP_TIMEOUT_MS,
    jobRepository: repository,
  });

  const autoApply = createAutoApplyStack(env, repository);
  const llmAdapter = env.OPENAI_API_KEY
    ? new VercelAiOpenAiAdapter({
        apiKey: env.OPENAI_API_KEY,
        model: env.OPENAI_MODEL,
      })
    : null;
  const imports = createImportsStack(repository, {
    llmObjectGenerator: llmAdapter,
  });

  return {
    env,
    criteria,
    autoApplyCriteria,
    authProvider: autoApply.authProvider,
    mcpClient: autoApply.mcpClient,
    toolRegistry: autoApply.toolRegistry,
    autoApplyAdapter: autoApply.autoApplyAdapter,
    repository,
    discoverJobs: discovery.discoverJobs,
    discoveryService: discovery.discoveryService,
    discoveryAdapters: discovery.discoveryAdapters,
    autoApplySimplifyJobs: autoApply.autoApplySimplifyJobs,
    importJobsFromUrlFile: imports.importJobsFromUrlFile,
    importJobsFromJsonFile: imports.importJobsFromJsonFile,
  };
}
