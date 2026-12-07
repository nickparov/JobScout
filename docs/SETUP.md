# JobScout setup (macOS)

End-to-end guide for a fresh machine. JobScout is **macOS-only** (Keychain + browser OAuth). There is no Docker support.

## Requirements

- macOS with a default browser
- Node.js **20 or 22** ([nvm](https://github.com/nvm-sh/nvm) recommended; repo has `.nvmrc` → 22)
- For Autopilot: [Simplify+](https://simplify.jobs) with Autopilot credits, plus a place to host a public HTTPS JSON file (GitHub Pages works)

## 1. Install

```bash
cd JobScout   # or your local clone path
nvm use
npm install
cp .env.example .env
```

Native modules (`sqlite3`, `keytar`) compile for your Node version. If you switch Node majors, run `npm rebuild`.

## 2. Configure search defaults

Edit:

- [`src/modules/discovery/config/jobSearch.config.ts`](../src/modules/discovery/config/jobSearch.config.ts) — **discover** keywords, location, workplace types, nationwide remote
- [`src/modules/autoApply/config/autoApplySearch.config.ts`](../src/modules/autoApply/config/autoApplySearch.config.ts) — **Autopilot** keywords, workplaceTypes, location (if HYBRID), includeKeywordSearch, excludePreviouslyApplied, MCP pacing
- [`data/company-boards.json`](../data/company-boards.json) — Greenhouse/Lever/Ashby/… board tokens and Workday career sites

CLI flags (`--keyword`, `--location`, `--source`, `--limit`, …) override config for a single `discover` run. Autopilot reads `autoApplySearch.config` only (no CLI location/workplace merge yet).

Optional env (see [`.env.example`](../.env.example)):

| Variable | Role |
| --- | --- |
| `MAX_RESULTS` | Default discover insert target |
| `DISCOVERY_ADAPTER_CONCURRENCY` | Parallel adapters |
| `JOB_REPO` / `SQLITE_PATH` | `sqlite` (default) or `memory` |
| `MCP_*` / `AUTO_APPLY_*` | Autopilot pacing and safety caps |

## 3. First discovery (no Simplify auth)

```bash
npm run discover -- --limit 20
npm run discover:stats
npm run jobs:list -- --status PENDING
```

SQLite file defaults to `./data/jobs.db` (gitignored).

## 4. Simplify OAuth (Autopilot only)

### 4a. Client ID Metadata Document (CIMD)

Simplify expects a **public HTTPS** metadata document. The `client_id` field must equal the document URL.

```bash
npm run auth:metadata -- --url https://your.domain/oauth-client-metadata.json
```

Host that JSON at the URL (template also lives in [`public/oauth-client-metadata.json`](../public/oauth-client-metadata.json)). Then set in `.env`:

```bash
OAUTH_CLIENT_METADATA_URL=https://your.domain/oauth-client-metadata.json
```

Redirect URIs must stay loopback:

- `http://127.0.0.1:8765/callback`
- `http://localhost:8765/callback`

### 4b. Sign in

```bash
npm run auth:simplify -- --force
```

A browser opens. Approve **`mcp:read`** and **`mcp:write`**. Tokens are stored in macOS Keychain under service **`jobscout`**.

If you previously used an older service name, `--force` clears and re-auths under `jobscout`.

Check tools:

```bash
npm run mcp:tools
```

Logout:

```bash
npm run auth:logout
```

## 5. Jobs board UI

```bash
npm run api
cd ui && npm install && npm run dev
```

Open http://localhost:5173 — **Jobs**, **Import**, **Stats** (submitted last 7 days), **Ops** (Discover with a job limit). Autopilot remains CLI-only.

## 6. Import jobs from JSON

**URL list** — JSON array of URL strings (LinkedIn `safety/go` wrappers are unwrapped). Rows are `EXTERNAL` / `PENDING`:

```bash
npm run jobs:import-urls -- --file docs/external/links_29_nov.json
npm run jobs:list -- --status PENDING
```

**Job objects** — JSON array of job payloads. Required: `title`, `company`, `applicationUrl` (optional location, workplace, salary, …). `source` is always `EXTERNAL` and `externalId` is a hash of the apply URL (file values are ignored). In-file duplicates are skipped; status is `PENDING`:

```bash
npm run jobs:import-json -- --file path/to/jobs.json
```

Or use the dual upload lanes on **Import** (`http://localhost:5173/import`). Personal dumps under `docs/external/` are gitignored.

## 7. Autopilot

Ensure your Simplify Autopilot profile is complete (resume, settings) in the Simplify product UI.

```bash
npm run jobs:auto-apply -- --jobsnum 5
# Faster MCP pacing for local testing only:
npm run jobs:auto-apply -- --jobsnum 3 --no-throttle
```

| `stoppedReason` | Exit |
| --- | --- |
| `target_reached`, `feed_exhausted`, `credits_exhausted`, `safety_limit`, `pagination_loop` | 0 |
| `cancelled`, `run_timeout` | 130 |
| Preflight / auth errors | 1 |

Autopilot does **not** drain the discovery `PENDING` queue; it uses Simplify matches/search feeds. Discovery exports remain useful for manual review.

## 8. Troubleshooting

| Symptom | What to try |
| --- | --- |
| `sqlite3` NODE_MODULE_VERSION mismatch | `nvm use` then `npm rebuild sqlite3` |
| Keychain / keytar errors | Grant Keychain access when prompted; re-run `auth:simplify -- --force` |
| `insufficient_scope` / missing `mcp:write` | Re-auth with `--force` and approve write/Apply in Simplify consent |
| CIMD / client_id errors | Confirm hosted JSON `client_id` equals the exact public URL |
| OAuth callback never returns | Keep the CLI process running; open the printed URL if the browser did not launch; port `8765` free |
| Empty discover | Expand keywords/boards; try `--source=GREENHOUSE --limit 10`; check network |

## What not to commit

- `.env` and real CIMD URLs with private details you do not want public
- `data/jobs.db` and Keychain tokens (tokens are not files—do not export them into the repo)
- `docs/exports/*` (personal company/apply URL lists)

See the root [README](../README.md) for the product overview.
