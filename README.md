# JobScout

**A local job-hunt toolkit: multi-source discovery, a SQLite jobs board, writing helpers, and optional Simplify Autopilot.**

JobScout helps you find, track, and act on openings from your machine. It is a TypeScript app for macOS with a CLI and a React jobs board (API + UI, also via Docker Compose).

Pairs with the browser companion **[JobScout Extension](https://github.com/nickparov/JobScoutExtension)** — capture apply links and job details from pages you visit, then bring them into this jobs board via Import.

- **Discover** — pull newest-first openings from **10** public ATS / search sources (Greenhouse, Lever, Ashby, Himalayas, SmartRecruiters, Recruitee, Jobicy, Workday, Workable, Rippling), filter by location/title, dedupe, and store eligible jobs in SQLite. Run from `npm run discover` or the Discover page.
- **Jobs board** — browse PENDING / SUBMITTED jobs, mark applied, import URL lists, and see weekly submission stats.
- **Write** — paste a job description and generate a short welcome message or cover letter (OpenAI).
- **Autopilot** *(optional, CLI-only)* — submit via Simplify over MCP (`npm run jobs:auto-apply`). Separate from Discover: own config and candidate feed; does not scrape employer sites or drain the discover queue.

![JobScout jobs board](docs/screenshots/screenshot1.png)

## Why it exists

Built as a hands-on portfolio project: Clean / Hexagonal TypeScript, real multi-adapter discovery, OAuth + MCP integration, and a durable local job store. Discovery never talks to Simplify; Autopilot never scrapes ATS HTML.

## Features

- Newest-first discovery with fair-share soft ceilings, then deepen without refetching
- Deduplication across runs (source id, apply URL, requisition id)
- Location / workplace filtering (configurable; defaults favor Chicago + US remote)
- SQLite persistence with a jobs board UI, stats, and company/URL exports
- Separate Simplify Autopilot CLI with pacing, credit checks, and safety stop reasons
- macOS Keychain token storage (`keytar`) for Autopilot OAuth

## Platform

**macOS** for the CLI Autopilot path (Keychain + OAuth loopback). Requires Node.js **20 or 22**.

Discover and the **jobs board** (Express API + React UI) run locally or via Docker Compose against the same SQLite file; they do not need Simplify auth.

Autopilot also needs a **Simplify+** subscription and a public Client ID Metadata Document (CIMD) you host yourself.

## Quick start

```bash
nvm use          # Node 20 or 22 — see .nvmrc
npm install
cp .env.example .env

# Optional: tune keywords / location
# edit src/modules/discovery/config/jobSearch.config.ts
# edit data/company-boards.json

# Discovery does not need Simplify auth
npm run discover -- --limit 20
npm run discover:stats
```

For Autopilot, complete OAuth once (details in [docs/SETUP.md](docs/SETUP.md)):

```bash
npm run auth:metadata -- --url https://your.domain/oauth-client-metadata.json
# Host that JSON, set OAUTH_CLIENT_METADATA_URL in .env
npm run auth:simplify -- --force   # approve mcp:read + mcp:write
npm run jobs:auto-apply -- --jobsnum 5
```

After renaming from an older Keychain service id, run `auth:simplify -- --force` again.

## How it works

```mermaid
flowchart LR
  Discover["Discover: 10 ATS/search adapters"] --> Store["SQLite jobs"]
  Board["Jobs board UI/API"] --> Store
  Auth["auth:simplify Keychain"] --> Autopilot["Autopilot: Simplify MCP"]
  Autopilot --> Store
```

| Path | What it does |
| --- | --- |
| **Discover** | HTTP adapters → filter → dedupe → SQLite (`PENDING`). CLI or UI. No MCP. |
| **Jobs board** | Review/manage stored jobs, Write, Import, Stats, start Discover. No Autopilot. |
| **Autopilot** | Separate CLI: MCP matches/search → `auto_apply_to_job`. Own config; does **not** consume discover `PENDING`. |

Deeper diagrams: [discover flow](docs/mermaid-diagrams/discover/discover-flow.md) · [discover concurrency](docs/mermaid-diagrams/discover/discover-concurrency.md) · [stored data](docs/mermaid-diagrams/discover-stored-data.md) · [autopilot flow](docs/mermaid-diagrams/autopilot-flow.md) · [UI pages](docs/mermaid-diagrams/ui-pages.md) · [API endpoints](docs/mermaid-diagrams/api-endpoints.md)

## Commands

| Command | Purpose |
| --- | --- |
| `npm run discover` | Multi-source discovery |
| `npm run discover:stats` / `stats-all` | Company + URL stats |
| `npm run discover:export*` | Text exports under `docs/exports/` (gitignored) |
| `npm run jobs:auto-apply` | Simplify Autopilot (`--jobsnum`, `--no-throttle`) |
| `npm run jobs:import-urls` | Import a JSON array of apply URLs (`--file`) into SQLite as `EXTERNAL` / `PENDING` |
| `npm run jobs:import-json` | Import a JSON array of job objects (`--file`) as `EXTERNAL`; `externalId` is a hash of `applicationUrl` |
| `npm run jobs:list` / `stats` / `export*` | Job store helpers |
| `npm run auth:simplify` | OAuth login (Keychain) |
| `npm run auth:logout` | Clear Keychain tokens |
| `npm run mcp:tools` | List live MCP tools |

Run `npx tsx src/main.ts help` for full flag help.

## Jobs board (UI + API)

React UI + Express API against the same SQLite file:

| Page | Purpose |
| --- | --- |
| **Jobs** | PENDING / SUBMITTED list (50/page); mark applied, unmark, delete |
| **Write** | Paste a JD → generate short welcome message or cover letter (OpenAI via Vercel AI SDK) |
| **Import** | Upload JSON URL arrays (`jobs:import-urls`) or job objects (`jobs:import-json`) |
| **Stats** | Bar chart of SUBMITTED + outside-app submissions for the last 7 local days; add/remove today's outside count |
| **Discover** | Start multi-source discovery with location mode + max-new-jobs; live progress + log |

**Autopilot is CLI-only** (`npm run jobs:auto-apply`) — not available in the UI/API, and not wired into Discover.

```bash
# Local
npm run api                 # Express on :3001 (Sequelize → data/jobs.db)
cd ui && npm install && npm run dev   # React on :5173

# Or both containers (shared ./data volume)
docker compose up --build
# UI http://localhost:5173  ·  API http://localhost:3001/health
```

## Project layout

```text
src/
  platform/        # job-kernel, config, persistence, http, util
  modules/
    discovery/     # ATS adapters, DiscoverJobs, /api/discovers
    jobs/          # board API + IJobRepository impl
    stats/         # weekly submitted stats
    ai/            # Write page LLM
    autoApply/     # Simplify Autopilot over MCP (CLI)
  main.ts          # CLI entry
  server.ts        # API entry
ui/                # React + Vite jobs board
data/              # company-boards.json; local jobs.db (gitignored)
docs/              # setup, architecture notes, mermaid flows
public/            # OAuth CIMD template
docker-compose.yml # api + ui
```

## Docs

- [Setup guide (macOS)](docs/SETUP.md) — CIMD, Keychain, first Autopilot run
- [Architecture](ARCHITECTURE.md) — layers and extension points
- [JobScout Extension](https://github.com/nickparov/JobScoutExtension) — browser companion for capturing jobs into Import

## Config

| What | Where |
| --- | --- |
| Discover keywords / location / workplace | [`src/modules/discovery/config/jobSearch.config.ts`](src/modules/discovery/config/jobSearch.config.ts) |
| Autopilot search / title gates (separate) | [`src/modules/autoApply/config/autoApplySearch.config.ts`](src/modules/autoApply/config/autoApplySearch.config.ts) |
| ATS board tokens / Workday sites | [`data/company-boards.json`](data/company-boards.json) |
| Condensed career bio (Write page) | [`docs/career-description.txt`](docs/career-description.txt) |
| OpenAI key / model for Write | `OPENAI_API_KEY`, `OPENAI_MODEL` in [`.env.example`](.env.example) |
| Env defaults | [`.env.example`](.env.example) → copy to `.env` (never commit `.env`) |

## Development

```bash
nvm use
npm test
npm run typecheck
```

## Safety and ethics

- Respect employer and ATS terms of use; keep request pacing reasonable.
- Autopilot uses your Simplify account and credits—you are responsible for submissions.
- Host your own CIMD; do not commit secrets, tokens, or personal export files.

## Contributing

Issues and PRs that improve adapters, docs, or safety controls are welcome. Keep changes focused and add tests where behavior changes.

## License

[MIT](LICENSE)
