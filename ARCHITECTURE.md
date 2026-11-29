# Architecture

JobScout is a modular monolith with Clean / Hexagonal boundaries. **macOS CLI** — multi-source discovery plus Simplify Autopilot over MCP.

## Layers

```text
CLI (presentation)
  → Application (use cases + services + ports)
    → Domain (entities, enums, pure types)
Infrastructure implements ports and is wired in the composition root.
```

### Domain

Pure TypeScript models: `Job`, `JobSource`, `JobStatus`, `JobSearchCriteria`, `DiscoveryResult`, `AutoApplyResult`, `CompanyBoard`. No framework or MCP imports.

### Application

- Ports: `IJobDiscoveryAdapter`, `IAutoApplyAdapter`, `IJobRepository`, `ICompanyBoardRegistry`, `IMcpClient`
- Services: `JobDiscoveryService` (multi-adapter fan-out), `JobFilteringService`, `JobDeduplicationService`
- Use cases: `DiscoverJobs` (ATS/search adapters only — no Simplify MCP), `AutoApplySimplifyJobs` (Simplify Autopilot only)

Discovery orchestration never imports Simplify MCP tool names.

### Infrastructure

- `discovery/` — ATS/search adapters, company board registry, HTTP helpers
- `mcp/` — generic MCP client + OAuth (Keychain-backed; Autopilot only)
- `simplify/` — Simplify tool registry + Autopilot adapter (MCP apply path)
- `persistence/` — in-memory and SQLite job repositories
- `logging/` — Pino

### Presentation

CLI commands in `src/main.ts` with thin argument parsing, `JobResultsPresenter`, and `discoverCompanyList` for company/URL exports.

## Extension points

Add a new discovery platform by:

1. Implementing `IJobDiscoveryAdapter`
2. Registering it in `src/composition-root.ts`

`JobDiscoveryService` fans out across all registered adapters (optional `--source` filter), with soft per-source ceilings and isolated failures.

Apply path:

- `AutoApplySimplifyJobs` — Simplify Autopilot over MCP (no employer browser)

## Current non-goals

Docker, OpenAI agents, concurrent application workers, dashboard, queue worker orchestration, and browser/extension-driven apply.
