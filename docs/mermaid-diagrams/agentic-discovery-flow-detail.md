# Agentic discovery flow (detail)

Runtime visual companion to [agentic-discovery-flow.md](agentic-discovery-flow.md). Shows the path as coded: entry → use case → `ToolLoopAgent` → tools → fit/register → stop reason. The model chooses which tool runs next; budgets, evidence refs, filters, and stop reasons stay in deterministic code. Wiring: [agentic-discovery-deps.md](agentic-discovery-deps.md).

Tool order is model-driven. Before a normal completion the runtime still expects at least one `searchWeb`, and one `searchDiscoverySource` when adapters exist.

---

## 1. End-to-end run lifecycle

```mermaid
flowchart TD
  CLI["CLI: npm run discover:agent"] --> UC["DiscoverJobsWithAgent.execute"]
  HTTP["HTTP: POST /api/runs/discover-agent"] --> UC
  Ops["Ops UI /ops"] --> HTTP

  UC --> Merge["Merge agentDiscoveryConfig + overrides"]
  Merge --> Abort["AbortController: wall-clock + parent cancel"]
  Abort --> Ctx["new DiscoveryRunContext"]
  Ctx --> AgentRun["JobDiscoveryAgent.run"]

  AgentRun --> Tools["createDiscoveryTools: 9 tools closed over ctx"]
  AgentRun --> Instr["buildDiscoveryInstructions"]
  Tools --> Loop["ToolLoopAgent.generate"]
  Instr --> Loop

  Loop --> StopWhen{"stopWhen?"}
  StopWhen -->|"isStepCount maxAgentSteps"| AfterLoop["Back to use case"]
  StopWhen -->|"hasToolCall finishDiscovery"| AfterLoop
  StopWhen -->|"ctx.shouldStopLoop"| AfterLoop
  StopWhen -->|no| Loop

  AfterLoop --> Tokens["ctx.addTokenUsage from generate"]
  Tokens --> Resolve["ctx.resolveStopReason"]
  Resolve --> Return["Return stopReason counters elapsedMs steps log"]
```

---

## 2. Tool loop — all 9 tools

One agent step: the model picks a tool, the server runs it, results update `DiscoveryRunContext`, then stop conditions are checked.

```mermaid
flowchart TD
  Step["ToolLoopAgent step"] --> Pick{"Model picks a tool"}

  Pick --> ListSrc["listDiscoverySources"]
  Pick --> SearchWeb["searchWeb"]
  Pick --> SearchSrc["searchDiscoverySource"]
  Pick --> Inspect["inspectJobPage"]
  Pick --> Exists["checkJobExists"]
  Pick --> Fit["evaluateJobFit"]
  Pick --> Register["registerDiscoveredJobs"]
  Pick --> Progress["getDiscoveryProgress"]
  Pick --> Finish["finishDiscovery"]

  ListSrc --> ListDo["Return adapter sourceIds"]
  SearchWeb --> WebDo["reserveWebSearch → OpenAI web_search → putEvidence web_search"]
  SearchSrc --> SrcDo["reserveSourceCall → adapter.discover → putEvidence adapter"]
  Inspect --> InspectDo["reservePageInspection → PublicJobPageReader → putEvidence page_inspect"]
  Exists --> ExistsDo["repository.findByApplicationUrl"]
  Fit --> FitDo["reserveFitEvaluation → OpenAiJobFitEvaluator → putFit + titleMatch"]
  Register --> RegDo["fitToStatus → JobFilteringService → upsert or dry-run"]
  Progress --> ProgDo["ctx.progressSnapshot"]
  Finish --> FinishDo["ctx.requestFinish"]

  ListDo --> Update["Update evidence fit counters logs"]
  WebDo --> Update
  SrcDo --> Update
  InspectDo --> Update
  ExistsDo --> Update
  FitDo --> Update
  RegDo --> Update
  ProgDo --> Update
  FinishDo --> Update

  Update --> Check{"shouldStopLoop or stopWhen?"}
  Check -->|no| Step
  Check -->|yes| EndStep["Exit generate; use case finalizes"]
```

### Tool side effects

| Tool | Budget reserve | Evidence / fit | Ctx flags |
| --- | --- | --- | --- |
| `listDiscoverySources` | — | — | log only |
| `searchWeb` | `reserveWebSearch` | `type: web_search` | `webSearchDone` |
| `searchDiscoverySource` | `reserveSourceCall` | `type: adapter` | `sourceSearchDone` |
| `inspectJobPage` | `reservePageInspection` | `type: page_inspect` | — |
| `checkJobExists` | — | — | — |
| `evaluateJobFit` | `reserveFitEvaluation` | `putFit` + response `titleMatch` | — |
| `registerDiscoveredJobs` | may auto `reserveFitEvaluation` | reads evidence + fit | counters / DB |
| `getDiscoveryProgress` | — | — | snapshot only |
| `finishDiscovery` | — | — | `finishRequested` |

`titleMatch` comes from `titleMatchesKeywords` after `normalizeRoleText` (e.g. `Front End` ≡ `Frontend`, `Full-Stack` ≡ `Fullstack`). Fit scoring still runs when `titleMatch` is false so the register safety net can demote residual STRONG/GOOD mismatches to `NEEDS_REVIEW`.

---

## 3. Candidate pipeline — evidence → DB

```mermaid
flowchart TD
  Evidence["Evidence refs in DiscoveryRunContext"] --> EvalFit["evaluateJobFit"]
  EvalFit --> TitleHint["Return fit + titleMatch"]
  TitleHint --> Decision{"fit.decision"}

  Decision -->|STRONG or GOOD| PrefPending["fitToStatus → PENDING"]
  Decision -->|WEAK| PrefReview["fitToStatus → NEEDS_REVIEW"]
  Decision -->|NO_FIT| PrefSkip["fitToStatus → SKIPPED"]

  PrefPending --> Register["registerDiscoveredJobs"]
  PrefReview --> Register
  PrefSkip --> Register

  Register --> MissingFit{"Fit missing for primaryRef?"}
  MissingFit -->|yes| AutoFit["Auto-call fitEvaluator once"]
  MissingFit -->|no| MapCand["mapAgentCandidate"]
  AutoFit --> MapCand

  MapCand -->|invalid| RejectInv["rejected++ INVALID_EVIDENCE"]
  MapCand -->|ok| Sponsor{"NOT_SUPPORTED sponsorship?"}

  Sponsor -->|yes| ForceNoFit["Force decision NO_FIT"]
  Sponsor -->|no| Status["preferredStatus = fitToStatus"]
  ForceNoFit --> Status

  Status --> Filter["JobFilteringService.evaluate"]
  Filter -->|"REJECT title_not_relevant and preferred PENDING"| TitleGate["Demote to NEEDS_REVIEW"]
  Filter -->|"REJECT other and preferred PENDING"| RejectHard["rejected++ no DB write"]
  Filter -->|"explicit_no_sponsorship"| ForceSkip["Persist as SKIPPED"]
  Filter -->|ok or non-PENDING fit| Persist{"dryRun?"}

  TitleGate --> Persist
  ForceSkip --> Persist

  Persist -->|yes| Would["wouldInsert / wouldReview / wouldSkip"]
  Persist -->|no| Upsert["repository.upsertDiscoveredJob"]

  Upsert -->|duplicate| Dup["duplicates++"]
  Upsert -->|inserted PENDING| Pend["pendingInserted++"]
  Upsert -->|inserted NEEDS_REVIEW| Rev["needsReview++"]
  Upsert -->|inserted SKIPPED| Skip["skipped++"]
```

---

## 4. Stop-reason resolution

Mirrors `DiscoveryRunContext.resolveStopReason` priority after the agent loop returns.

```mermaid
flowchart TD
  Start["resolveStopReason failed?"] --> Aborted{"signal.aborted?"}
  Aborted -->|yes| Cancelled["CANCELLED"]
  Aborted -->|no| Failed{"failed === true?"}

  Failed -->|yes| FailedOut["FAILED"]
  Failed -->|no| Target{"targetReached?"}

  Target -->|yes| TargetOut["TARGET_REACHED"]
  Target -->|no| Budget{"budgetExhausted?"}

  Budget -->|yes| BudgetOut["BUDGET_EXHAUSTED"]
  Budget -->|no| Coverage{"webSearchDone and sourceSearchDone if adapters?"}

  Coverage -->|no| Partial["PARTIAL_FAILURE"]
  Coverage -->|yes| FinishReq{"finishRequested?"}

  FinishReq -->|yes| Exhausted["SEARCH_EXHAUSTED"]
  FinishReq -->|no| Fallback["SEARCH_EXHAUSTED if still RUNNING"]
```

`shouldStopLoop` (checked during the tool loop) is true when target is reached, budget is exhausted, `finishRequested`, or the abort signal fires. `budgetExhausted` covers wall-clock elapsed, cost cap, unproductive-search cap, and abort.
