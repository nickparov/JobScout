import { JobSource } from '../../domain/enums/JobSource.js';

export interface CliArgs {
  command: string;
  limit?: number;
  jobsNum?: number;
  status?: string;
  source?: JobSource;
  keywords?: string[];
  location?: string;
  workplace?: string;
  /** Geography preset: CHICAGO_METRO | CHICAGO_PLUS_US_REMOTE | US_REMOTE_HYBRID */
  locationScope?: string;
  maxPages?: number;
  nationwideRemote?: boolean;
  /** Absolute URL (e.g. auth:metadata client metadata). */
  url?: string;
  /** Path to JSON URL-array file for jobs:import-urls. */
  file?: string;
  /** Agent discovery: target actionable PENDING jobs. */
  target?: number;
  maxMinutes?: number;
  maxCostUsd?: number;
  prompt?: string;
  dryRun: boolean;
  noThrottle: boolean;
  persist: boolean;
  force: boolean;
  help: boolean;
}

function parseSource(value: string | undefined): JobSource | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toUpperCase();
  const match = Object.values(JobSource).find((entry) => entry === normalized);
  return match;
}

function pushKeywords(args: CliArgs, value: string | undefined): void {
  if (!value || value.trim().length === 0) return;
  if (!args.keywords) args.keywords = [];
  args.keywords.push(value);
}

export function parseArgs(argv: string[]): CliArgs {
  const [, , command = 'help', ...rest] = argv;
  const args: CliArgs = {
    command,
    dryRun: false,
    noThrottle: false,
    persist: true,
    force: false,
    help: false,
  };

  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--no-throttle') {
      args.noThrottle = true;
    } else if (token === '--force') {
      args.force = true;
    } else if (token === '--no-persist') {
      args.persist = false;
    } else if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--target') {
      const value = rest[i + 1];
      i += 1;
      args.target = Number(value);
    } else if (token?.startsWith('--target=')) {
      args.target = Number(token.split('=')[1]);
    } else if (token === '--max-minutes') {
      const value = rest[i + 1];
      i += 1;
      args.maxMinutes = Number(value);
    } else if (token?.startsWith('--max-minutes=')) {
      args.maxMinutes = Number(token.split('=')[1]);
    } else if (token === '--max-cost-usd') {
      const value = rest[i + 1];
      i += 1;
      args.maxCostUsd = Number(value);
    } else if (token?.startsWith('--max-cost-usd=')) {
      args.maxCostUsd = Number(token.split('=')[1]);
    } else if (token === '--prompt') {
      const value = rest[i + 1];
      i += 1;
      if (value !== undefined) args.prompt = value;
    } else if (token?.startsWith('--prompt=')) {
      args.prompt = token.slice('--prompt='.length);
    } else if (token === '--nationwide-remote') {
      args.nationwideRemote = true;
    } else if (token === '--no-nationwide-remote') {
      args.nationwideRemote = false;
    } else if (token === '--limit') {
      const value = rest[i + 1];
      i += 1;
      args.limit = Number(value);
    } else if (token?.startsWith('--limit=')) {
      args.limit = Number(token.split('=')[1]);
    } else if (token === '--jobsnum') {
      const value = rest[i + 1];
      i += 1;
      args.jobsNum = Number(value);
    } else if (token?.startsWith('--jobsnum=')) {
      args.jobsNum = Number(token.slice('--jobsnum='.length));
    } else if (token === '--status') {
      const value = rest[i + 1];
      i += 1;
      if (value !== undefined) args.status = value;
    } else if (token?.startsWith('--status=')) {
      const value = token.slice('--status='.length);
      if (value.length > 0) args.status = value;
    } else if (token === '--source') {
      const value = rest[i + 1];
      i += 1;
      const source = parseSource(value);
      if (source) args.source = source;
    } else if (token?.startsWith('--source=')) {
      const source = parseSource(token.slice('--source='.length));
      if (source) args.source = source;
    } else if (token === '--keyword' || token === '--keywords') {
      const value = rest[i + 1];
      i += 1;
      pushKeywords(args, value);
    } else if (token?.startsWith('--keyword=')) {
      pushKeywords(args, token.slice('--keyword='.length));
    } else if (token?.startsWith('--keywords=')) {
      pushKeywords(args, token.slice('--keywords='.length));
    } else if (token === '--location') {
      const value = rest[i + 1];
      i += 1;
      if (value !== undefined) args.location = value;
    } else if (token?.startsWith('--location=')) {
      args.location = token.slice('--location='.length);
    } else if (token === '--workplace') {
      const value = rest[i + 1];
      i += 1;
      if (value !== undefined) args.workplace = value;
    } else if (token?.startsWith('--workplace=')) {
      args.workplace = token.slice('--workplace='.length);
    } else if (token === '--location-scope') {
      const value = rest[i + 1];
      i += 1;
      if (value !== undefined) args.locationScope = value;
    } else if (token?.startsWith('--location-scope=')) {
      args.locationScope = token.slice('--location-scope='.length);
    } else if (token === '--max-pages') {
      const value = rest[i + 1];
      i += 1;
      args.maxPages = Number(value);
    } else if (token?.startsWith('--max-pages=')) {
      args.maxPages = Number(token.slice('--max-pages='.length));
    } else if (token === '--url') {
      const value = rest[i + 1];
      i += 1;
      if (value !== undefined) args.url = value;
    } else if (token?.startsWith('--url=')) {
      args.url = token.slice('--url='.length);
    } else if (token === '--file') {
      const value = rest[i + 1];
      i += 1;
      if (value !== undefined) args.file = value;
    } else if (token?.startsWith('--file=')) {
      args.file = token.slice('--file='.length);
    }
  }

  return args;
}

export function printHelp(): void {
  console.log(`JobScout — multi-source discovery + Simplify Autopilot (macOS)

Usage:
  npm run auth:metadata -- --url https://your.domain/oauth-client-metadata.json
  npm run auth:logout
  npm run auth:simplify -- [--force]
  npm run mcp:tools
  npm run discover -- [options]
  npm run discover:agent -- [--target N] [--max-minutes N] [--max-cost-usd N] [--prompt "..."] [--dry-run]
  npm run discover:stats
  npm run discover:stats-all
  npm run discover:export
  npm run discover:export-unsubmitted
  npm run discover:export-all
  npm run jobs:auto-apply -- [--jobsnum N] [--no-throttle]
  npm run jobs:import-urls -- --file path/to/urls.json
  npm run jobs:list -- [--status STATUS]
  npm run jobs:stats
  npm run jobs:stats-all
  npm run jobs:export -- [--status STATUS]
  npm run jobs:export-all -- [--status STATUS]

Discover options (CLI overrides src/config/jobSearch.config.ts):
  --limit N                 Cap newly inserted eligible jobs (default: MAX_RESULTS / 500)
  --source SOURCE           Single adapter: GREENHOUSE, LEVER, ASHBY, HIMALAYAS, …
  --keyword "Title"         Repeatable; comma-separated also OK (--keywords=…)
  --location "Chicago, IL"  Location string used by search APIs + filters
  --workplace REMOTE,HYBRID Workplace allowlist
  --location-scope SCOPE    CHICAGO_METRO | CHICAGO_PLUS_US_REMOTE | US_REMOTE_HYBRID
  --max-pages N             Max pages/boards pages per query (default 20)
  --nationwide-remote       Allow US/nationwide remote (default from config / scope)
  --no-nationwide-remote    Disable nationwide remote acceptance
  --no-persist              Do not write discoveries to the repository

Other flags:
  --jobsnum N               Autopilot submissions to attempt (default 30)
  --url URL                 Client metadata URL for auth:metadata
  --file PATH               JSON array of URL strings (jobs:import-urls)
  --limit N                 Discover insert cap
  --force                   Clear stored tokens first (auth:simplify)
  --no-throttle             Disable 2-5s MCP pacing (Autopilot testing only)
  --status STATUS           Filter jobs:list / jobs:export* by status

Notes:
  discover                 → multi-source ATS/search adapters (no MCP); newest-first per source
  discover:agent           → tool-calling agent (web search + adapters + fit eval); requires OPENAI_API_KEY
  discover:stats / export  → company + apply URL + applied yes/no (today / all)
  discover:export-unsubmitted → today only, exclude SUBMITTED
  jobs:stats / jobs:export → JSON/count helpers (unchanged)
  jobs:auto-apply          → Simplify Autopilot only (MCP)
  jobs:import-urls         → import JSON URL list into SQLite (EXTERNAL / PENDING)

Agent flags:
  --target N               Actionable PENDING inserts to aim for (default 100)
  --max-minutes N          Wall-clock budget (default 10)
  --max-cost-usd N         Estimated local cost ceiling (default 3)
  --prompt "..."           Optional objective (cannot override hard filters)
  --dry-run                Real search/fit; no job DB writes (still incurs API cost)


jobs:auto-apply exits:
  0   target_reached | feed_exhausted | credits_exhausted | safety_limit | pagination_loop
  130 cancelled | run_timeout
  1   preflight / auth / unexpected errors
`);
}
