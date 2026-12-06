# Discover concurrency

How `JobDiscoveryService.discover` schedules adapters: parallel with a concurrency cap, fair-share soft-stops that **hold** live iterators, then a deepen pass that continues those iterators with caps lifted (no second `discover()` / no HTTP refetch of already-buffered pages).

Related: [discover-flow.md](./discover-flow.md).

**Code:** [`JobDiscoveryService.ts`](../../../src/modules/discovery/application/services/JobDiscoveryService.ts), [`semaphore.ts`](../../../src/platform/util/semaphore.ts).

## Caps

| Name | Typical | Role |
| --- | --- | --- |
| `maxResults` | Ops/CLI limit | Shared stop when new inserts reach this |
| `concurrency` | `DISCOVERY_ADAPTER_CONCURRENCY` (default 3) | Max adapters draining at once |
| `softCeiling` | `ceil(maxResults / adapterCount)` | Fair-share insert budget per source (wave 1) |
| `retrieveCapWithoutInsert` | `max(100, softCeiling * 40)` | Soft-stop zero-insert sources early (wave 1) |

## Main mechanism

```mermaid
flowchart TD
  Start["JobDiscoveryService.discover"] --> Wave1["Wave 1: Promise.all + Semaphore"]
  Wave1 --> Fair["Drain each adapter.discover once<br/>softCeiling + zero-insert retrieveCap on"]
  Fair --> SoftStop["Soft-stop: hold AsyncIterator<br/>reason soft_ceiling or zero_insert_cap"]
  SoftStop --> NeedMore{"inserted less than maxResults<br/>and not cancelled?"}
  NeedMore -->|no| Done["Finalize runStatus"]
  NeedMore -->|yes| Deepen["Deepen: resume held iterators<br/>caps off — same stream, no refetch"]
  Deepen --> Done
```

## Resume without refetch

- Soft-stop stores the **live** `AsyncIterator` and stop reason; the generator is not abandoned.
- Deepen continues those iterators until stream end, target met, or cancel.
- `discover()` is called **once** per adapter per run.

## See also

- [discover-flow.md](./discover-flow.md) — entry → service → adapters → persist
- [discover-stored-data.md](../discover-stored-data.md)
