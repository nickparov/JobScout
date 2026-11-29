# Architecture

JobScout is a modular monolith with Clean / Hexagonal boundaries. **macOS CLI** — multi-source discovery plus Simplify Autopilot over MCP — plus a local **jobs board** (Express API + React UI) for PENDING/SUBMITTED CRUD-style status ops and short application-copy generation.

## Layers

```text
CLI / HTTP (presentation)
  → Application (use cases + services + ports)
    → Domain (entities, enums, pure types)
Infrastructure implements ports and is wired in the composition root
(createApp for CLI, createApiApp for the jobs API).
```

### Domain

Pure TypeScript models: `Job`, `JobSource`, `JobStatus`, `JobSearchCriteria`, `DiscoveryResult`, `AutoApplyResult`, `CompanyBoard`. No framework or MCP imports.

### Application

- Ports: `IJobDiscoveryAdapter`, `IAutoApplyAdapter`, `IJobRepository`, `ICompanyBoardRegistry`, `IMcpClient`, `ILlmTextGenerator`
- Services: `JobDiscoveryService` (multi-adapter fan-out), `JobFilteringService`, `JobDeduplicationService`
- Use cases: `DiscoverJobs` (ATS/search adapters only — no Simplify MCP), `AutoApplySimplifyJobs` (Simplify Autopilot only), jobs-board use cases `ListJobs`, `DeleteJob`, `MarkJobApplied`, `UnmarkJobPending`, plus writing use cases `GenerateCoverLetter` and `GenerateWelcomeShortMessage`

Discovery orchestration never imports Simplify MCP tool names.

### Infrastructure

- `discovery/` — ATS/search adapters, company board registry, HTTP helpers
- `mcp/` — generic MCP client + OAuth (Keychain-backed; Autopilot only)
- `simplify/` — Simplify tool registry + Autopilot adapter (MCP apply path)
- `persistence/` — in-memory, better-sqlite3 (CLI), and Sequelize/sqlite3 (API) job repositories against the same `jobs.db`
- `llm/` — `VercelAiOpenAiAdapter` (Vercel AI SDK + `@ai-sdk/openai`) implementing `ILlmTextGenerator`
- `career/` — loads `docs/career-description.txt` for writing prompts
- `logging/` — Pino

### Presentation

CLI commands in `src/main.ts` with thin argument parsing, `JobResultsPresenter`, and `discoverCompanyList` for company/URL exports.

HTTP jobs board in `src/presentation/http/` (Express) + `src/server.ts`, with React UI under `ui/`. Docker Compose runs `api` + `ui` (no reverse proxy).

## Extension points

Add a new discovery platform by:

1. Implementing `IJobDiscoveryAdapter`
2. Registering it in `src/composition-root.ts`

`JobDiscoveryService` fans out across all registered adapters (optional `--source` filter), with soft per-source ceilings and isolated failures.

Apply path:

- `AutoApplySimplifyJobs` — Simplify Autopilot over MCP (no employer browser)

Writing / LLM path:

1. Implement `ILlmTextGenerator` (or swap the `@ai-sdk/*` provider inside `VercelAiOpenAiAdapter`)
2. Wire it in `src/api-composition-root.ts`
3. Use cases stay unchanged — they only depend on the port + career profile text

## Current non-goals

Concurrent application workers, queue worker orchestration, browser/extension-driven apply, and API auth (local tool).
