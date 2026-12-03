import type { Environment } from '../../../platform/config/environment.js';
import type { IJobRepository } from '../../../platform/job-kernel/application/ports/IJobRepository.js';
import { AutoApplySimplifyJobs } from '../application/use-cases/AutoApplySimplifyJobs.js';
import { McpClient } from '../infrastructure/mcp/McpClient.js';
import { SimplifyOAuthProvider } from '../infrastructure/mcp/auth/OAuthProvider.js';
import { SimplifyAutoApplyAdapter } from '../infrastructure/simplify/SimplifyAutoApplyAdapter.js';
import { SimplifyToolRegistry } from '../infrastructure/simplify/SimplifyToolRegistry.js';

export interface AutoApplyStack {
  authProvider: SimplifyOAuthProvider;
  mcpClient: McpClient;
  toolRegistry: SimplifyToolRegistry;
  autoApplyAdapter: SimplifyAutoApplyAdapter;
  autoApplySimplifyJobs: AutoApplySimplifyJobs;
}

export function createAutoApplyStack(
  env: Environment,
  jobRepository: IJobRepository
): AutoApplyStack {
  const authProvider = new SimplifyOAuthProvider({
    callbackPort: env.OAUTH_CALLBACK_PORT,
    callbackPath: env.OAUTH_CALLBACK_PATH,
    ...(env.OAUTH_CLIENT_METADATA_URL
      ? { clientMetadataUrl: env.OAUTH_CLIENT_METADATA_URL }
      : {}),
    ...(env.OAUTH_CLIENT_ID ? { staticClientId: env.OAUTH_CLIENT_ID } : {}),
    ...(env.OAUTH_CLIENT_SECRET
      ? { staticClientSecret: env.OAUTH_CLIENT_SECRET }
      : {}),
  });

  const mcpClient = new McpClient({
    serverUrl: env.SIMPLIFY_MCP_URL,
    authProvider,
    requestTimeoutMs: env.MCP_REQUEST_TIMEOUT_MS,
  });

  const toolRegistry = new SimplifyToolRegistry();
  const autoApplyAdapter = new SimplifyAutoApplyAdapter(mcpClient, toolRegistry);

  return {
    authProvider,
    mcpClient,
    toolRegistry,
    autoApplyAdapter,
    autoApplySimplifyJobs: new AutoApplySimplifyJobs(
      autoApplyAdapter,
      jobRepository
    ),
  };
}
