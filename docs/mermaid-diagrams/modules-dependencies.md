# Module dependencies

Modular monolith layout after the `modules/*` + `platform/job-kernel` split. Arrows mean **compile-time import / depends on**.

```mermaid
flowchart TB
  subgraph roots [Composition roots]
    CLIRoot["composition-root createApp"]
    APIRoot["api-composition-root createApiApp"]
  end

  subgraph platform [platform]
    JobKernel["job-kernel\nJob DiscoveredJob enums\nIJobRepository\ngroupJobsByDay"]
    PlatRest["config logging sequelize shell\nsemaphore createHttpApp shell"]
  end

  subgraph features [modules]
    Jobs["jobs\nboard UCs + jobsRouter\nSequelize/InMemory impl"]
    Discovery["discovery\nadapters filter DiscoverJobs\ndiscoversRouter DiscoverRunRegistry"]
    Stats["stats\nweekly + external store"]
    AI["ai\ncover letter / welcome"]
    AutoApply["autoApply\nSimplify MCP Autopilot"]
  end

  Jobs -->|"implements"| JobKernel
  Discovery --> JobKernel
  Stats --> JobKernel
  AutoApply --> JobKernel

  Discovery -.->|"must not import"| AutoApply
  AI -.->|"no Job repo today"| JobKernel

  CLIRoot --> Jobs
  CLIRoot --> Discovery
  CLIRoot --> AutoApply
  CLIRoot --> JobKernel
  CLIRoot --> PlatRest

  APIRoot --> Jobs
  APIRoot --> Discovery
  APIRoot --> Stats
  APIRoot --> AI
  APIRoot --> JobKernel
  APIRoot --> PlatRest

  PlatRest -->|"must not import"| features
```

## Ownership vs shared contract

| Concern | Lives in |
| --- | --- |
| `Job`, `DiscoveredJob`, `JobSource`, `JobStatus`, `IJobRepository` | `platform/job-kernel` |
| `/api/jobs` board CRUD + repo **implementations** | `modules/jobs` |
| File import + upload history (`/api/imports`) | `modules/imports` |
| Discover adapters, filtering, `/api/discovers` | `modules/discovery` |
| Weekly stats + external submissions | `modules/stats` |
| LLM writing (`/api/ai`) | `modules/ai` |
| Simplify Autopilot CLI + `autoApplySearch.config` | `modules/autoApply` |
| Env, DB open/migrate, HTTP shell | `platform/*` (non-kernel) |

## Wiring factories

- `modules/jobs/wiring/createJobsBoard` / `createJobRepository`
- `modules/imports/wiring/createImportsStack`
- `modules/discovery/wiring/createDiscoveryStack`
- `modules/stats/wiring/createStatsStack`
- `modules/ai/wiring/createAiStack`
- `modules/autoApply/wiring/createAutoApplyStack`
