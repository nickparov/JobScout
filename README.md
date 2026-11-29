# JobScout

**Scout jobs across public ATS and search APIs. Apply with Simplify Autopilot.**

JobScout is a local TypeScript CLI for macOS. It discovers openings from **10 sources** (Greenhouse, Lever, Ashby, Himalayas, SmartRecruiters, Recruitee, Jobicy, Workday, Workable, Rippling), stores them in SQLite, and can submit via **Simplify Autopilot** over MCP—without driving a browser against employer sites.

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

**macOS only.** Requires Node.js **20 or 22**, macOS Keychain, and a browser for the OAuth loopback flow. There is no Docker image.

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

Deeper diagrams: [discover flow](docs/mermaid-diagrams/discover-flow.md) · [stored data](docs/mermaid-diagrams/discover-stored-data.md) · [autopilot flow](docs/mermaid-diagrams/autopilot-flow.md)

## Commands

| Command | Purpose |
| --- | --- |
| `npm run discover` | Multi-source discovery |
| `npm run discover:stats` / `stats-all` | Company + URL stats |
| `npm run discover:export*` | Text exports under `docs/exports/` (gitignored) |
| `npm run jobs:auto-apply` | Simplify Autopilot (`--jobsnum`, `--no-throttle`) |
| `npm run jobs:list` / `stats` / `export*` | Job store helpers |
| `npm run auth:simplify` | OAuth login (Keychain) |
| `npm run auth:logout` | Clear Keychain tokens |
| `npm run mcp:tools` | List live MCP tools |

Run `npx tsx src/main.ts help` for full flag help.

## Project layout

```text
src/
  application/     # use cases, ports, services
  domain/          # entities, enums, pure types
  infrastructure/  # discovery adapters, MCP, SQLite
  presentation/    # CLI parsing + presenters
  config/          # env + jobSearch.config.ts
data/              # company-boards.json; local jobs.db (gitignored)
docs/              # setup, architecture notes, mermaid flows
public/            # OAuth CIMD template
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
