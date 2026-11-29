import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

loadDotenv();

const envSchema = z.object({
  SIMPLIFY_MCP_URL: z.string().url().default('https://mcp.simplify.jobs/mcp'),
  OAUTH_CALLBACK_PORT: z.coerce.number().int().positive().default(8765),
  OAUTH_CALLBACK_PATH: z.string().default('/callback'),
  /**
   * HTTPS URL of the Client ID Metadata Document (CIMD).
   * Required for Simplify: their AS supports CIMD, not dynamic client registration.
   * The JSON at this URL must set client_id to this exact URL.
   */
  OAUTH_CLIENT_METADATA_URL: z.string().url().optional(),
  /** Optional pre-registered public client id (alternative to CIMD). */
  OAUTH_CLIENT_ID: z.string().min(1).optional(),
  OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
  MCP_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  MCP_MIN_DELAY_MS: z.coerce.number().int().nonnegative().default(2_000),
  MCP_MAX_DELAY_MS: z.coerce.number().int().nonnegative().default(5_000),
  MAX_RESULTS: z.coerce.number().int().positive().default(500),
  /** Wall-clock limit for jobs:auto-apply; 0 disables. Default 30 minutes. */
  AUTO_APPLY_RUN_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(1_800_000),
  AUTO_APPLY_MAX_MATCH_PAGES: z.coerce.number().int().positive().default(50),
  AUTO_APPLY_MAX_SEARCH_PAGES: z.coerce.number().int().positive().default(50),
  AUTO_APPLY_MAX_CONSECUTIVE_SKIPS: z.coerce.number().int().positive().default(100),
  AUTO_APPLY_MAX_ATTEMPTS: z.coerce.number().int().positive().optional(),
  DISCOVERY_ADAPTER_CONCURRENCY: z.coerce.number().int().positive().default(3),
  DISCOVERY_HTTP_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  COMPANY_BOARDS_PATH: z.string().default('./data/company-boards.json'),
  JOB_REPO: z.enum(['memory', 'sqlite']).default('sqlite'),
  SQLITE_PATH: z.string().default('./data/jobs.db'),
  API_PORT: z.coerce.number().int().positive().default(3001),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  /** Optional — required for Write / cover-letter generation endpoints. */
  OPENAI_API_KEY: z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim() === '' ? undefined : value,
    z.string().min(1).optional()
  ),
  OPENAI_MODEL: z.string().min(1).default('gpt-4o-mini'),
  CAREER_DESCRIPTION_PATH: z.string().default('./docs/career-description.txt'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
});

export type Environment = z.infer<typeof envSchema>;

export function loadEnvironment(overrides: Record<string, string | undefined> = {}): Environment {
  const merged = { ...process.env, ...overrides };
  return envSchema.parse(merged);
}
