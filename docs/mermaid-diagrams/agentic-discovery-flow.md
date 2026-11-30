# Agentic discovery flow

## What this is

An AI **tool-calling** discovery path that searches the live web, reuses the existing ATS adapters, scores each posting against your career profile, and writes jobs into SQLite with `PENDING` / `NEEDS_REVIEW` / `SKIPPED`.

It is **independent** of `npm run discover` (deterministic multi-source fan-out). Both can share the same DB and adapter pool, but they are different use cases. Requires `OPENAI_API_KEY`.

Wiring / DI tree: [agentic-discovery-deps.md](agentic-discovery-deps.md). Full runtime diagrams (all tools, candidate pipeline, stop reasons): [agentic-discovery-flow-detail.md](agentic-discovery-flow-detail.md).

---

## Who starts a run

All entry points call the **same** use case: `DiscoverJobsWithAgent.execute`.

| Entry | How |
| --- | --- |
| CLI | `npm run discover:agent -- [--target N] [--workplace …] [--location-scope …] [--dry-run] [--prompt "..."]` |
| HTTP | `POST /api/runs/discover-agent` → poll `GET /api/runs/:id` → optional `POST /api/runs/:id/cancel` |
| Ops UI | Agentic Job Discovery section on `/ops` (same HTTP APIs) |

Per-run **workplace types** and **locationScope** (`CHICAGO_METRO` | `CHICAGO_PLUS_US_REMOTE` | `US_REMOTE_HYBRID`) come from Ops/CLI/HTTP and are applied both to agent search guidance and to `JobFilteringService` (e.g. `US_REMOTE_HYBRID` accepts non-Chicago US hybrid such as NYC).

Docker: set `COMPANY_BOARDS_PATH=/data/company-boards.json` (compose does this) so ATS adapters load boards from the `./data` volume. If API startup logs `active=0`, `searchDiscoverySource` will return `0/0` instantly. After restart, expect Greenhouse/Lever/etc. to return candidates when boards exist for that ATS.

---

## What happens in order

Think of one run as: **set up context → agent loop → finalize**.

### 1. Use case setup (`DiscoverJobsWithAgent`)

1. Merge default budgets from `agentDiscovery.config.ts` with CLI/HTTP overrides.
2. Create an `AbortController` for the wall-clock deadline; also abort if the parent signal (SIGINT / cancel) fires.
3. Build a **run-scoped** `DiscoveryRunContext` with:
   - budgets and counters
   - career profile text
   - optional objective
   - evidence map + fit-result map
   - log sink (`onLog`)
4. Call `JobDiscoveryAgent.run({ ctx, criteria })`.

### 2. Agent setup (`JobDiscoveryAgent`)

1. Build the 9 tools via `createDiscoveryTools` (they close over this run’s `ctx`).
2. Build system instructions (career profile + mid-level guidance + objective).
3. Start AI SDK `ToolLoopAgent` with stop conditions:
   - max steps reached
   - `finishDiscovery` was called
   - runtime says stop (target / budget / cancel)

### 3. The LLM tool loop (repeats)

Each step the model **picks a tool**, the server **executes it**, the result goes **back to the model**, and it decides the next move.

```mermaid
flowchart TD
  Start[Use case creates DiscoveryRunContext] --> Loop[ToolLoopAgent step]
  Loop --> Choose{Model chooses a tool}
  Choose --> Exec[Server executes tool]
  Exec --> Store[Update evidence fit counters logs]
  Store --> Check{Target budget cancel or finish?}
  Check -->|no| Loop
  Check -->|yes| End[Use case sets stopReason and returns]
```

### 4. Typical productive path (not a fixed script)

The model is free to reorder, but a healthy run looks like:

1. `listDiscoverySources` — see which adapters exist
2. `searchWeb` — live OpenAI web search → candidate URL evidence
3. and/or `searchDiscoverySource` — run a registered adapter
4. `inspectJobPage` — fetch posting text into evidence (needed for good fit)
5. `evaluateJobFit` — structured JSON score vs career + `agentFitScoring.json`; response includes `titleMatch`
6. `registerDiscoveredJobs` — map fit → status → filter → upsert (or dry-run `WOULD_*`); register STRONG/GOOD immediately
7. `getDiscoveryProgress` — see remaining target / budgets
8. Keep calling tools until the PENDING target or budget; when stuck, call `finishDiscovery` (do not end with text-only below target)

**Minimum before a “normal” completion:** at least one real `searchWeb`, and at least one adapter search when adapters exist.

Run logs stream via `onLog` and persist on `discover_runs.log_text` through `DiscoverRunRegistry` (buffered flush about every 100 lines; hydrated on `GET /api/runs/:id`).

### 5. Finalize

The **runtime** (not the model) chooses the stop reason, e.g. `TARGET_REACHED`, `BUDGET_EXHAUSTED`, `SEARCH_EXHAUSTED`, `CANCELLED`, `PARTIAL_FAILURE`, `FAILED`. Committed jobs stay in the DB even if a later step fails or the run is cancelled.

---

## Tools

| Tool | What it does |
| --- | --- |
| `searchWeb` | Live OpenAI hosted `web_search`; stores URL candidates as evidence |
| `inspectJobPage` | SSRF-safe public page read; stores description text for fit |
| `listDiscoverySources` | Lists registered adapter IDs (no secrets) |
| `searchDiscoverySource` | Runs an existing `IJobDiscoveryAdapter.discover()` |
| `checkJobExists` | Local DB lookup by application URL |
| `evaluateJobFit` | Structured Zod JSON fit vs career profile + scoring config; also returns `titleMatch` |
| `registerDiscoveredJobs` | Fit → status → filter/dedupe/upsert (or dry-run) |
| `getDiscoveryProgress` | Counters and remaining budgets |
| `finishDiscovery` | Requests stop; runtime still sets the final reason |

---

## Fit → status routing

After `evaluateJobFit`, registration maps decisions like this:

| Fit / policy outcome | DB status | Counts toward actionable target? |
| --- | --- | --- |
| `STRONG` or `GOOD` | `PENDING` | Yes |
| `WEAK` | `NEEDS_REVIEW` | No |
| `NO_FIT` | `SKIPPED` | No |
| Explicit no sponsorship | `SKIPPED` | No |
| `STRONG`/`GOOD` + hard reject `title_not_relevant` only | `NEEDS_REVIEW` (safety net) | No |

Scoring rules (mid-level preference, thresholds, stack keywords) live in [`config/agentFitScoring.json`](../../config/agentFitScoring.json). Hard location/workplace filters from `JobFilteringService` still apply on the PENDING path. Title matching uses `normalizeRoleText` so compound variants align (`Front End` / `Front-End` ≡ `Frontend`, `Full Stack` ≡ `Fullstack`, etc.). Other hard rejects (`location_ineligible`, `workplace_type_mismatch`, …) still drop PENDING candidates with no DB write.

---

## Mental model

```text
CLI / Ops / HTTP
    → DiscoverJobsWithAgent          (budgets, timeout, context)
        → JobDiscoveryAgent          (ToolLoopAgent + instructions)
            → tools                  (search / inspect / fit / register)
                → evidence + fit maps in DiscoveryRunContext
                → SQLite via repository
    → stopReason + counters + log
```

Deterministic code owns safety (SSRF checks, evidence refs, filters, status mapping, budgets). The model owns **search strategy** (which query/source next).
