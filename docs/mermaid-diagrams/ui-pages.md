# UI pages

React jobs board (`ui/`) — React Router shell with shared header nav and page outlets.

```mermaid
flowchart TD
  Entry["main.tsx BrowserRouter"] --> Routes["Routes"]
  Routes --> App["App layout: BrandIcon + NavLinks + Outlet"]
  Routes --> Redirect["/ index Navigate to /jobs"]

  App --> Jobs["/jobs JobsPage"]
  App --> Write["/write WritePage"]
  App --> Import["/import ImportPage"]
  App --> Stats["/stats StatsPage"]
  App --> Ops["/ops OpsPage"]

  Jobs --> JobsApi["GET/DELETE/POST /api/jobs..."]
  Write --> WritingApi["POST /api/writing/generate"]
  Import --> ImportApi["POST /api/jobs/import-urls"]
  Stats --> StatsApi["GET /api/stats/submitted-weekly"]
  Ops --> RunsApi["POST/GET /api/runs discover + discover-agent"]
```

| Route | Page | Purpose |
| --- | --- | --- |
| `/` | redirect | Sends to `/jobs` |
| `/jobs` | JobsPage | PENDING / SUBMITTED list; apply icon, ⋮ Remove/Unmark; selection mode + batch apply/unmark/delete via `POST /api/jobs/batch` |
| `/write` | WritePage | Paste JD → welcome message or cover letter |
| `/import` | ImportPage | Upload JSON URL array |
| `/stats` | StatsPage | SUBMITTED counts for last 7 local days |
| `/ops` | OpsPage | Deterministic Discover + Agentic Discovery (budgets, workplace types, locationScope, live PENDING/review counters, cancel, persisted agent log) |
