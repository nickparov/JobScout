# Architecture

JobScout is a **modular monolith**: capability modules under `src/modules/*`, shared platform under `src/platform/*`, wired by composition roots (`createApp` for CLI, `createApiApp` for the API).

## Layout

```text
src/platform/
  job-kernel/  # Shared Job contract (entity, enums, IJobRepository, day helpers)
  config/ logging/ persistence/ http/ util/

src/modules/
  jobs/        # Board feature: ListJobs/import/batch HTTP + repo implementations
  discovery/   # ATS adapters, filtering, DiscoverJobs, runs registry + /api/discovers
  stats/       # Weekly submitted stats + external submissions
  ai/          # LLM features (cover letter / welcome today; more later)
  autoApply/   # Simplify Autopilot over MCP (CLI)
```

Each feature module owns its application (ports/services/use cases beyond the shared kernel), infrastructure, and presentation slice. Factories live in `*/wiring/`.

### Dependency direction

- **`platform/job-kernel`** is the shared contract — discovery, stats, autoApply, and jobs import types + `IJobRepository` from here.
- **`modules/jobs`** implements the port (Sequelize/InMemory) and owns `/api/jobs` board use cases. It does **not** re-own the Job entity.
- **discovery** must not import Simplify MCP / autoApply.
- **ai** stays independent of the job repo unless a future use case needs it.
- Platform must not import `modules/*`. Composition roots only assemble (HTTP mounts routers; Sequelize `initModels` is injected).

```text
features → platform/job-kernel (types + port)
modules/jobs/infrastructure → implements IJobRepository
```

### Diagrams

- [docs/mermaid-diagrams/modules-dependencies.md](docs/mermaid-diagrams/modules-dependencies.md) — module dependency graph
- [docs/mermaid-diagrams/discover/discover-flow.md](docs/mermaid-diagrams/discover/discover-flow.md) — discover pipeline
- [docs/mermaid-diagrams/discover/discover-concurrency.md](docs/mermaid-diagrams/discover/discover-concurrency.md) — adapter semaphore + soft ceiling
- [docs/mermaid-diagrams/api-endpoints.md](docs/mermaid-diagrams/api-endpoints.md) — HTTP surface by module

### Extension points

- New ATS: implement `IJobDiscoveryAdapter` under `modules/discovery`, register in `createDiscoveryStack`.
- New LLM feature: add use case + port under `modules/ai`, wire in `createAiStack`.
- AI HTTP path: `/api/ai` (generate text under `/generate/text`).

## Current non-goals

Concurrent application workers, queue worker orchestration, browser/extension-driven apply, and API auth (local tool).
