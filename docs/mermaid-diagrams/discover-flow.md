# Discover flow

JobScout multi-source discovery pipeline (10 adapters; no Simplify MCP).

```mermaid
flowchart TD
  CLI["CLI: npm run discover"] --> Parse["parseArgs + mergeDiscoverCriteria"]
  Parse --> Config["jobSearch.config.ts + env defaults"]
  Parse --> Main["main.ts discover case"]
  Config --> Main
  Main --> DJ["DiscoverJobs.execute"]
  DJ --> JDS["JobDiscoveryService.discover"]

  JDS --> Select["Select adapters: all or --source"]
  Select --> Reset["deduplicationService.reset"]
  Reset --> FanOut["Fan out with Semaphore concurrency"]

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

  GH --> Registry["CompanyBoardRegistry"]
  LV --> Registry
  ASH --> Registry
  SR --> Registry
  RT --> Registry
  WD --> Registry
  RP --> Registry
  HIM --> SearchAPI["Search / feed APIs"]
  JC --> SearchAPI
  WA --> SearchAPI

  Registry --> MapSort["Map DTO to DiscoveredJob + newest-first sort"]
  SearchAPI --> MapSort

  MapSort --> SoftCap{"Soft per-source ceiling?"}
  SoftCap -->|hit| Pause["Stop / rebalance later"]
  SoftCap -->|ok| InRunDedup{"In-run duplicate?"}

  InRunDedup -->|yes| DupCount["duplicates++"]
  InRunDedup -->|no| Filter["JobFilteringService.evaluate"]

  Filter -->|REJECT| Filtered["filteredOut++"]
  Filter -->|ACCEPT or NEEDS_REVIEW| Persist{"persist !== false?"}

  Persist -->|no| CountOnly["Count toward target only"]
  Persist -->|yes| Upsert["IJobRepository.upsertDiscoveredJob"]

  Upsert --> Existing{"Existing row?"}
  Existing -->|yes| Rediscover["Merge fields; keep status; rediscovered++ — not printed"]
  Existing -->|no| Insert["Insert; persist NEEDS_REVIEW when needed; onJob print; inserted++"]

  Insert --> Target{"inserted >= maxResults?"}
  CountOnly --> Target
  Rediscover --> More["Continue stream"]
  DupCount --> More
  Filtered --> More
  Pause --> More

  Target -->|yes| Done["COMPLETED_TARGET_MET"]
  Target -->|no| More
  More --> SoftCap

  Done --> Summary["DiscoveryResult + bySource stats"]
  FanOut -->|adapter error| Partial["PARTIAL_FAILURE; others continue"]
  MapSort -->|board or page timeout| SkipUnit["Skip that board/page; continue source"]
  SkipUnit --> SoftCap
  Partial --> Summary
  Summary --> Presenter["JobResultsPresenter.printSummary"]
```

## Location policy

- **REMOTE:** US only (clear US markers, or bare Remote/Anywhere when `includeNationwideRemote`). Non-US remotes (Europe, Toronto, India, …) are **REJECT**.
- **HYBRID / ONSITE:** Chicago metro only.

## Failure isolation

- **Across sources:** one adapter failure does not stop other adapters (`PARTIAL_FAILURE`).
- **Within a source:** one board/page timeout or 5xx is skipped; remaining boards/queries continue. Only user cancel aborts the whole run.
- **Timeouts** are classified as `REQUEST_TIMEOUT` (not cancel). Ctrl+C / abort signal is `CANCELLED`.
- **Soft retrieve cap:** during fair-share, a source with 0 inserts stops after `max(100, softCeiling * 40)` retrieves.
- CLI prints **newly inserted** jobs only (not rediscovered).

