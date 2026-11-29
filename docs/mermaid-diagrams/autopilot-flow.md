# Autopilot flow

Simplify Autopilot path (`npm run jobs:auto-apply`). Independent of multi-source `discover` — uses MCP tools and your Simplify account.

```mermaid
flowchart TD
  CLI["CLI: jobs:auto-apply --jobsnum N"] --> Connect["McpClient.connect + OAuth Keychain"]
  Connect --> UC["AutoApplySimplifyJobs.execute"]
  UC --> Pre["adapter.preflight"]
  Pre -->|incomplete profile| FailProf["throw PROFILE_INCOMPLETE"]
  Pre -->|credits less or equal 0| FailCred["throw / stop credits_exhausted"]
  Pre -->|ok| Target["target = min jobsNum credits"]
  Target --> Loop{"submitted less than target?"}
  Loop -->|no| StopTarget["stoppedReason target_reached"]
  Loop -->|yes| Feed{"matches pages then search_jobs"}
  Feed -->|page of candidates| Cand["Next candidate"]
  Feed -->|feeds empty| StopFeed["stoppedReason feed_exhausted"]
  Cand --> SkipCheck{"Already applied / filters?"}
  SkipCheck -->|skip| Skipped["skipped++"]
  SkipCheck -->|submit| Apply["adapter.submit auto_apply_to_job"]
  Apply -->|ok| Sub["submitted++; upsert job SUBMITTED"]
  Apply -->|no credits| StopCred["credits_exhausted"]
  Apply -->|error| FailRow["failed++; job ABORTED; continue"]
  Skipped --> Safety{"consecutive skips / pages / timeout?"}
  Sub --> Safety
  FailRow --> Safety
  Safety -->|hit| StopSafe["safety_limit or run_timeout or pagination_loop"]
  Safety -->|ok| Loop
  StopTarget --> Summary["AutoApplyResult + presenter"]
  StopFeed --> Summary
  StopCred --> Summary
  StopSafe --> Summary
```

## Notes

- Tokens live in macOS Keychain (service `jobscout`).
- Pacing: `MCP_MIN_DELAY_MS` / `MCP_MAX_DELAY_MS` (or `--no-throttle`).
- Discovery `PENDING` queue is **not** consumed by Autopilot.
- See [docs/SETUP.md](../SETUP.md) for CIMD and first-run auth.
