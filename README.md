# JobScout

**Scout jobs across public ATS and search APIs. Apply with Simplify Autopilot.**

JobScout is a local TypeScript CLI for macOS. It discovers openings from **10 sources** (Greenhouse, Lever, Ashby, Himalayas, SmartRecruiters, Recruitee, Jobicy, Workday, Workable, Rippling), stores them in SQLite, and can submit via **Simplify Autopilot** over MCP—without driving a browser against employer sites.

![JobScout jobs board](docs/screenshots/screenshot1.png)

## Why it exists

Built as a hands-on portfolio project: Clean / Hexagonal TypeScript, real multi-adapter discovery, OAuth + MCP integration, and a durable local job store. Discovery never talks to Simplify; Autopilot never scrapes ATS HTML.

## Features

- Newest-first discovery with soft per-source ceilings so one board cannot dominate
- Deduplication across runs (source id, apply URL, requisition id)
- Location / workplace filtering (configurable; defaults favor Chicago + US remote)
- SQLite persistence with stats and company/URL exports
- Simplify Autopilot with pacing, credit checks, and safety stop reasons
- macOS Keychain token storage (`keytar`) for OAuth

## Platform

**macOS** for the CLI Autopilot path (Keychain + OAuth loopback). Requires Node.js **20 or 22**.

The **jobs board** (Express API + React UI) runs locally or via Docker Compose against the same SQLite file; it does not need Simplify auth.

Autopilot also needs a **Simplify+** subscription and a public Client ID Metadata Document (CIMD) you host yourself.

## Quick start

```bash
nvm use          # Node 20 or 22 — see .nvmrc
npm install
cp .env.example .env

# Optional: tune keywords / location
# edit src/config/jobSearch.config.ts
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
  Discover["discover 10 sources"] --> Store["SQLite jobs"]
  Auth["auth:simplify Keychain"] --> Autopilot["jobs:auto-apply MCP"]
  Autopilot --> Store
```

| Path | What it does |
| --- | --- |
| **Discover** | HTTP adapters → filter → dedupe → SQLite. No MCP. |
| **Autopilot** | MCP `get_my_matches` / `search_jobs` → `auto_apply_to_job`. Updates job status when applicable. |

Deeper diagrams: [discover flow](docs/mermaid-diagrams/discover-flow.md) · [agentic discovery](docs/mermaid-diagrams/agentic-discovery-flow.md) · [agentic deps](docs/mermaid-diagrams/agentic-discovery-deps.md) · [stored data](docs/mermaid-diagrams/discover-stored-data.md) · [autopilot flow](docs/mermaid-diagrams/autopilot-flow.md) · [UI pages](docs/mermaid-diagrams/ui-pages.md) · [API endpoints](docs/mermaid-diagrams/api-endpoints.md)

## Commands

| Command | Purpose |
| --- | --- |
| `npm run discover` | Multi-source discovery |
| `npm run discover:agent` | Agentic discovery (web search + adapters + fit eval; needs `OPENAI_API_KEY`) |
| `npm run smoke:web-search` | Live smoke proving OpenAI hosted `web_search` |
| `npm run discover:stats` / `stats-all` | Company + URL stats |
| `npm run discover:export*` | Text exports under `docs/exports/` (gitignored) |
| `npm run jobs:auto-apply` | Simplify Autopilot (`--jobsnum`, `--no-throttle`) |
| `npm run jobs:import-urls` | Import a JSON array of apply URLs (`--file`) into SQLite as `EXTERNAL` / `PENDING` |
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
| **Import** | Upload JSON URL arrays (`jobs:import-urls`) |
| **Stats** | Bar chart of SUBMITTED jobs for the last 7 local days |
| **Ops** | Start Discover with a max-new-jobs limit; poll progress + log |

**Autopilot is CLI-only** (`npm run jobs:auto-apply`) — not available in the UI/API.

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
  application/     # use cases, ports, services
  domain/          # entities, enums, pure types
  infrastructure/  # discovery adapters, MCP, SQLite + Sequelize
  presentation/    # CLI + Express HTTP adapter
  config/          # env + jobSearch.config.ts
  server.ts        # jobs API entrypoint
ui/                # React + Vite jobs board
data/              # company-boards.json; local jobs.db (gitignored)
docs/              # setup, architecture notes, mermaid flows
public/            # OAuth CIMD template
docker-compose.yml # api + ui
```

## Docs

- [Setup guide (macOS)](docs/SETUP.md) — CIMD, Keychain, first Autopilot run
- [Architecture](ARCHITECTURE.md) — layers and extension points
- [Simplify MCP notes](docs/simplify-mcp-capabilities.md)

## Config

| What | Where |
| --- | --- |
| Keywords, location, workplace | [`src/config/jobSearch.config.ts`](src/config/jobSearch.config.ts) |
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
