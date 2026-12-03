# Discover stored data

What JobScout discovery persists (SQLite `jobs` table by default; same shape in memory repo). Domain shape lives in **`platform/job-kernel`**; Sequelize/InMemory adapters live in **`modules/jobs`**. Autopilot may later set lifecycle statuses such as `SUBMITTED` / `ABORTED`.

```mermaid
erDiagram
  JOBS {
    text id PK "UUID"
    text source "GREENHOUSE LEVER ASHBY HIMALAYAS SMARTRECRUITERS RECRUITEE JOBICY WORKDAY WORKABLE RIPPLING SIMPLIFY EXTERNAL"
    text external_id "source-native id; UNIQUE with source"
    text employer_requisition_id "optional cross-source key; unique when set"
    text title
    text company
    text location
    text workplace_type "REMOTE HYBRID ONSITE"
    text employment_type
    real salary_min
    real salary_max
    text salary_currency
    text sponsorship_status "SUPPORTED NOT_SUPPORTED UNKNOWN"
    text source_url "posting / listing URL"
    text application_url "apply URL; unique when set"
    text application_destination "direct redirect listing"
    text posted_at "ISO timestamp from source"
    text status "see JobStatus"
    text discovered_at "first insert time"
    text updated_at "last upsert time"
  }
```

```mermaid
flowchart LR
  subgraph identity [Upsert identity match order]
    A["1. source + external_id"] --> B["2. application_url exact"]
    B --> C["3. employer_requisition_id"]
  end

  subgraph insertStatus [Status on first insert]
    D["ACCEPT + applicationUrl"] --> PENDING["PENDING"]
    E["ACCEPT without applicationUrl"] --> DISCOVERED["DISCOVERED"]
    F["NEEDS_REVIEW"] --> REVIEW["NEEDS_REVIEW"]
  end

  subgraph lifecycle [Later statuses not set by discover]
    PENDING --> IN_PROGRESS["IN_PROGRESS"]
    IN_PROGRESS --> SUBMITTED["SUBMITTED"]
    IN_PROGRESS --> ABORTED["ABORTED"]
    DISCOVERED --> SKIPPED["SKIPPED"]
  end

  subgraph notStored [Discovery-only; not persisted]
    G["alreadyApplied"]
    H["filterReason on onJob callback"]
  end
```

## Related: external submission days

Stats also reads `external_submission_days` (migration `006`): one row per local calendar `day` (`YYYY-MM-DD`) with an integer `count` of applications logged as submitted outside JobScout. Weekly Stats merges these counts with in-app `SUBMITTED` jobs.

## Notes

- Default file: `SQLITE_PATH` → `./data/jobs.db` (opened by `platform/persistence/sequelize`)
- Rediscovery updates mutable fields (`title`, `company`, URLs via `COALESCE`, etc.) but **does not reset** lifecycle status (`SUBMITTED`, `IN_PROGRESS`, …)
- Unique indexes: `(source, external_id)`, partial unique on `application_url`, partial unique on `employer_requisition_id`
- Company board seed (`data/company-boards.json`) is input for ATS adapters; it is not written by the discover upsert path
- See [modules-dependencies.md](./modules-dependencies.md)
