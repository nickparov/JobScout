# Agentic discovery — dependency tree

How `DiscoverJobsWithAgent` is wired: **who constructs what**, and **where each dependency is supplied**.

For the runtime loop (tools, fit routing, stop reasons), see [agentic-discovery-flow.md](agentic-discovery-flow.md).

```mermaid
flowchart TB
  Env[OPENAI_API_KEY OPENAI_MODEL] --> Roots
  Career[loadCareerProfile docs/career-description.txt] --> Roots
  Adapters[10 IJobDiscoveryAdapter pool] --> Roots
  Repo[IJobRepository SQLite] --> Roots

  subgraph Roots [Composition roots]
    CLI[composition-root.ts]
    API[api-composition-root.ts]
  end

  Roots --> Stack[createAgentDiscoveryStack]
  Stack --> Scoring[loadAgentFitScoring config/agentFitScoring.json]
  Stack --> Web[OpenAiWebSearchProvider]
  Stack --> Fit[OpenAiJobFitEvaluator]
  Stack --> Page[PublicJobPageReader]
  Stack --> Agent[JobDiscoveryAgent]
  Stack --> UC[DiscoverJobsWithAgent]

  CLI --> Main[main.ts discover:agent]
  API --> Runs[runsRouter POST discover-agent]
  Main --> UC
  Runs --> UC
  UC --> Ctx[DiscoveryRunContext]
  UC --> Agent
  Agent --> Tools[createDiscoveryTools]
  Tools --> Web
  Tools --> Fit
  Tools --> Page
  Tools --> Adapters
  Tools --> Repo
  Tools --> Filter[JobFilteringService]
  Tools --> Mapper[AgentDiscoveredJobMapper]
```

## Who supplies what

| Dependency | Supplied by | Used by |
| --- | --- | --- |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | Env (`.env`) via composition roots | Web search, fit evaluator, `JobDiscoveryAgent` model |
| Career profile text | `loadCareerProfile(CAREER_DESCRIPTION_PATH)` → `docs/career-description.txt` | Injected into run context + fit judge / agent instructions |
| Adapter pool (10 ATS/search) | Composition roots (same pool as deterministic discover) | `listDiscoverySources` / `searchDiscoverySource` |
| `IJobRepository` | SQLite / Sequelize in composition roots | `checkJobExists` / `registerDiscoveredJobs` |
| Fit scoring rules | `config/agentFitScoring.json` via `loadAgentFitScoring` | `OpenAiJobFitEvaluator` thresholds + prompt |
| Run budgets / dry-run / objective | CLI flags or `POST /api/runs/discover-agent` body | Merged into `DiscoveryRunContext` inside the use case |
| `AbortSignal` | CLI SIGINT or HTTP cancel (`DiscoverRunRegistry`) | Propagated into tools / LLM calls |
| `onLog` | CLI `console.log` or HTTP run registry append | Live Ops / CLI log lines |

## Construction order

1. Composition root checks `OPENAI_API_KEY`. If missing, `discoverJobsWithAgent` stays `null` (CLI errors; HTTP returns 503).
2. `createAgentDiscoveryStack` builds providers → `JobDiscoveryAgent` → wraps in `DiscoverJobsWithAgent`.
3. Entry point calls `DiscoverJobsWithAgent.execute(...)`.
4. Use case creates a fresh `DiscoveryRunContext`, then `agent.run({ ctx, criteria })`.
5. Agent builds the tool set with `createDiscoveryTools` (closed over that run’s context) and starts the `ToolLoopAgent`.
