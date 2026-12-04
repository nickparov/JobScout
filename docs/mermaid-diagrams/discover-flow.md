# Discover flow

JobScout multi-source discovery pipeline (10 adapters; no Simplify MCP).

**Modules:** `modules/discovery` orchestrates; persists via `platform/job-kernel` `IJobRepository` (implemented by `modules/jobs`).

Entry points: **CLI** (`npm run discover`) and **Ops UI** → `POST /api/runs/discover`.

```mermaid
flowchart TD
  CLI["CLI: npm run discover"] --> Parse["discovery parseArgs + mergeDiscoverCriteria"]
  Parse --> Config["modules/discovery/config/jobSearch.config"]
  Parse --> Env["platform/config environment"]
  Parse --> Main["main.ts discover case"]
  Config --> Main
  Env --> Main
  Main --> Stack["createDiscoveryStack"]
  Stack --> DJ["DiscoverJobs.execute"]

  UI["Ops UI: locationMode + limit"] --> API["POST /api/runs/discover"]
  API --> Mode["applyDiscoveryLocationMode + maxResults"]
  Mode --> Base["baseCriteria from jobSearch.config"]
  Base --> Mode
  Mode --> RegistryRun["DiscoverRunRegistry.start"]
  RegistryRun --> DJ

  DJ --> JDS["JobDiscoveryService.discover"]

  JDS --> Select["Select adapters: all or --source"]
  Select --> Reset["deduplicationService.reset"]
  Reset --> FanOut["Fan out with platform Semaphore"]

  FanOut --> GH["Greenhouse"]
  FanOut --> LV["Lever"]
  FanOut --> ASH["Ashby"]
  FanOut --> HIM["Himalayas"]
  FanOut --> SR["SmartRecruiters"]
  FanOut --> RT["Recruitee"]
  FanOut --> JC["Jobicy"]
  FanOut --> WD["Workday"]
  FanOut --> WA["Workable"]
  FanOut --> RP["Rippling"]

  GH --> Boards["CompanyBoardRegistry"]
  LV --> Boards
  ASH --> Boards
  SR --> Boards
  RT --> Boards
  WD --> Boards
  RP --> Boards
  HIM --> SearchAPI["Search / feed APIs"]
  JC --> SearchAPI
  WA --> SearchAPI

  Boards --> MapSort["Map DTO to DiscoveredJob + newest-first sort"]
  SearchAPI --> MapSort

  MapSort --> SoftCap{"Soft per-source ceiling?"}
  SoftCap -->|hit| Pause["Stop / rebalance later"]
  SoftCap -->|ok| InRunDedup{"In-run duplicate?"}

  InRunDedup -->|yes| DupCount["duplicates++"]
  InRunDedup -->|no| Filter["JobFilteringService.evaluate"]

  Filter --> TitleExcl{"Excluded level? Staff/Principal/..."}
  TitleExcl -->|yes| Filtered["filteredOut++ title_level_excluded"]
  TitleExcl -->|no| TitleExact{"Exact allowlist?\nSE / Senior SE / Forward Deployed …"}
  TitleExact -->|yes| WorkplaceLoc["workplace + location gates"]
  TitleExact -->|no| TitleTrack{"Frontend/Fullstack/React/JS-TS engineer-dev?"}
  TitleTrack -->|no| FilteredTitle["filteredOut++ title_not_relevant"]
  TitleTrack -->|yes| WorkplaceLoc

  WorkplaceLoc -->|REJECT| FilteredLoc["filteredOut++"]
  WorkplaceLoc -->|ACCEPT or NEEDS_REVIEW| Persist{"persist !== false?"}

  Persist -->|no| CountOnly["Count toward target only"]
  Persist -->|yes| Upsert["job-kernel IJobRepository.upsertDiscoveredJob"]

  Upsert --> Existing{"Existing row?"}
  Existing -->|yes| Rediscover["Merge fields; keep status; rediscovered++"]
  Existing -->|no| Insert["Insert; persist NEEDS_REVIEW when needed; onJob; inserted++"]

  Insert --> Target{"inserted >= maxResults?"}
  CountOnly --> Target
  Rediscover --> More["Continue stream"]
  DupCount --> More
  Filtered --> More
  FilteredTitle --> More
  FilteredLoc --> More
  Pause --> More

  Target -->|yes| DoneTarget["COMPLETED_TARGET_MET"]
  Target -->|no| More
  More --> SoftCap

  DoneTarget --> Summary["DiscoveryResult + bySource stats"]
  FanOut -->|adapter error| Partial["PARTIAL_FAILURE or FAILED; others continue"]
  FanOut -->|abort signal| Cancelled["CANCELLED"]
  MapSort -->|board or page timeout| SkipUnit["Skip that board/page; continue source"]
  SkipUnit --> SoftCap
  Partial --> Summary
  Cancelled --> Summary
  Summary --> CliOut["CLI: JobResultsPresenter.printSummary"]
  Summary --> ApiOut["API: DiscoverRunRegistry.complete + run log"]
```

See also [modules-dependencies.md](./modules-dependencies.md).

## Location modes (API / Ops UI)

`POST /api/runs/discover` body: `{ limit, locationMode? }`. Default `locationMode` is `CHICAGO`.

| UI label | `locationMode` | `locationScope` | `workplaceTypes` | `includeNationwideRemote` |
| --- | --- | --- | --- | --- |
| Chicago aimed | `CHICAGO` | `CHICAGO_METRO` | `REMOTE`, `HYBRID`, `ONSITE` | `false` |
| US remote only | `US_REMOTE` | `US_REMOTE_HYBRID` | `REMOTE` | `true` |
| Hybrid US only | `US_HYBRID` | `US_REMOTE_HYBRID` | `HYBRID` | `true` |

CLI still overrides via `--location-scope` / `--workplace` / `--nationwide-remote` (no `locationMode` id).

## Location policy (after mode / CLI criteria)

- **ONSITE:** Chicago metro only (any scope).
- **HYBRID:** Chicago metro for `CHICAGO_METRO` / `CHICAGO_PLUS_US_REMOTE`; any clear US domestic location for `US_REMOTE_HYBRID`.
- **REMOTE:** Non-US exclusive regions **REJECT**. Under `CHICAGO_METRO`, only Chicago (ambiguous → `NEEDS_REVIEW`). Under other scopes, clear US remote **ACCEPT**; bare Remote/Anywhere follows `includeNationwideRemote` (**ACCEPT** vs `NEEDS_REVIEW`).

## Title filtering

- Hard **REJECT** `title_level_excluded`: Staff, Principal, Distinguished, Fellow, Director, Manager, VP, Head of, Architect (Lead allowed).
- Must match a target track (**REJECT** `title_not_relevant` otherwise): Frontend, Full-Stack, React, or JS/TS + engineer/developer; **or** exact normalized title `software engineer` / `senior software engineer` / `forward deployed engineer` / `forward deployed software engineer`.

## Failure isolation

- **Across sources:** one adapter failure does not stop other adapters (`PARTIAL_FAILURE` if any inserts, else `FAILED`).
- **Within a source:** one board/page timeout or 5xx is skipped; remaining boards/queries continue. Only user cancel / abort signal aborts the whole run (`CANCELLED`).
- **Timeouts** are classified as `REQUEST_TIMEOUT` (not cancel).
- **Soft retrieve cap:** during fair-share, a source with 0 inserts stops after `max(100, softCeiling * 40)` retrieves.
- CLI / Ops `onJob` reports **newly inserted** jobs only (not rediscovered).
