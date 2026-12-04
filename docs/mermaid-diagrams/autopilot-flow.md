# Autopilot flow

Simplify Autopilot (`npm run jobs:auto-apply`) in **`modules/autoApply`**. Independent of multi-source discover. Persists via **`platform/job-kernel`** `IJobRepository` (impl in `modules/jobs`).

```mermaid
flowchart TD
  CLI["CLI: jobs:auto-apply"] --> Cfg["autoApplySearch.config"]
  CLI --> Stack["createAutoApplyStack"]
  Cfg --> UC["AutoApplySimplifyJobs.execute"]
  Stack --> UC

  UC --> Pre["resolveTools + preflight"]
  Pre -->|incomplete / no credits| FailEarly["throw and stop"]
  Pre -->|ok| Target["target = min jobsNum credits"]

  Target --> Matches["Phase 1: matches feed"]
  Matches --> ProcMatch["Process candidates\nwith title gates"]
  ProcMatch --> AfterMatches{"target met?"}
  AfterMatches -->|yes| Summary["AutoApplyResult"]
  AfterMatches -->|no| Kw{"includeKeywordSearch?"}
  Kw -->|no| Summary
  Kw -->|yes| Search["Phase 2: search_jobs by keywords\n+ workplace/location from config"]
  Search --> ProcSearch["Process candidates\nwith title gates"]
  ProcSearch --> Summary

  FailEarly --> Summary
```

```mermaid
flowchart TD
  Start["Candidate from matches or search"] --> Gates{"Skip?\ntitle gates + duplicate / disabled / tracker / local status"}
  Gates -->|skip| Cont["Continue"]
  Gates -->|ok| Upsert["Upsert + set IN_PROGRESS"]
  Upsert --> Submit["submit + confirmPending if needed"]
  Submit -->|success| Sub["SUBMITTED"]
  Submit -->|failure| Abort["ABORTED"]
  Sub --> Cont
  Abort --> Cont
  Cont --> Stop{"Stop run?\ntarget / credits / safety / timeout / cancel"}
  Stop -->|no| More["Next candidate or page"]
  Stop -->|yes| Done["Build AutoApplyResult"]
```

## High-level phases

1. **Preflight** — tools + profile/credits; set target.
2. **Matches** — personalized feed; **title exclusion + target-role** gates apply.
3. **Search fallback** — keyword search when needed; same title gates.
4. **Per candidate** — title/other skips → upsert → `IN_PROGRESS` → submit → `SUBMITTED` or `ABORTED`.
5. **Stop** — `target_reached`, `feed_exhausted`, `credits_exhausted`, `safety_limit`, `pagination_loop`, `run_timeout`, or `cancelled`.

### Title gates (`requireTitleMatch: true`)

```mermaid
flowchart TD
  Title["candidate.title"] --> Norm["normalizeRoleText"]
  Norm --> Excl{"Excluded level?\nStaff Principal Manager Architect ..."}
  Excl -->|yes| SkipLevel["skip title_level_excluded"]
  Excl -->|no| Exact{"Exact allowlist?\nSE / Senior SE / Forward Deployed …"}
  Exact -->|yes| Other["Continue other Autopilot skips / submit"]
  Exact -->|no| Track{"Frontend OR Fullstack OR React OR JS/TS\n+ engineer/developer?"}
  Track -->|no| SkipRole["skip title_not_relevant"]
  Track -->|yes| Other
```

## Notes

- Criteria: [`autoApplySearch.config.ts`](../../src/modules/autoApply/config/autoApplySearch.config.ts) — **not** discovery `jobSearch.config`.
- Discovery `PENDING` queue is **not** consumed; Autopilot only talks to Simplify MCP + local job rows.
- Tokens: macOS Keychain (`jobscout`). Pacing via `MCP_MIN_DELAY_MS` / `MCP_MAX_DELAY_MS`.
- See [docs/SETUP.md](../SETUP.md) and [modules-dependencies.md](./modules-dependencies.md).
