# Discover flow

Discovery pulls jobs from multiple board adapters, filters and dedupes them, and persists new eligible rows until `maxResults` (or streams end / cancel).

**Modules:** `modules/discovery` orchestrates; persists via `platform/job-kernel` `IJobRepository` (implemented by `modules/jobs`).

Entry points: **CLI** (`npm run discover`) and **Discover UI** → `POST /api/discovers`.

Scheduling (semaphore, fair-share, deepen): [discover-concurrency.md](./discover-concurrency.md).

```mermaid
flowchart TD
  CLI["CLI: npm run discover"] --> DJ["DiscoverJobs.execute"]
  DiscoverUI["Discover UI / POST /api/discovers"] --> DJ
  DJ --> JDS["JobDiscoveryService.discover"]

  JDS --> Adapters["Board adapters<br/>Greenhouse, Lever, Ashby, …"]
  Adapters --> Stream["DiscoveredJob stream"]
  Stream --> Gate["In-run dedupe → filter → upsert"]
  Gate --> Result["DiscoveryResult + bySource stats + run log"]
```

Filter and location rules live in `JobFilteringService` / `jobSearch.config` (and Discover `locationMode`). One adapter failure does not stop the others; cancel uses `AbortSignal` (`CANCELLED`).

## See also

- [discover-concurrency.md](./discover-concurrency.md) — fair-share soft-stops, held iterators, deepen
- [modules-dependencies.md](../modules-dependencies.md)
- [discover-stored-data.md](../discover-stored-data.md)
