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

  Jobs --> JobsApi["modules/jobs\nGET/DELETE/POST /api/jobs..."]
  Write --> WritingApi["modules/ai\nPOST /api/writing/generate"]
  Import --> ImportApi["modules/jobs\nPOST /api/jobs/import-urls\nPOST /api/jobs/import-jobs"]
  Stats --> StatsApi["modules/stats\nGET submitted-weekly / POST external"]
  Ops --> RunsApi["modules/discovery\nPOST/GET /api/runs discover"]
```

| Route | Page | Backend module | Purpose |
| --- | --- | --- | --- |
| `/` | redirect | — | Sends to `/jobs` |
| `/jobs` | JobsPage | jobs | PENDING / SUBMITTED list; apply / unmark / batch; **polls `GET /api/jobs` every 2s** (silent; pauses when tab hidden or mutation busy) |
| `/write` | WritePage | ai | Paste JD → welcome message or cover letter |
| `/import` | ImportPage | jobs | Upload JSON URL array or job objects |
| `/stats` | StatsPage | stats | Weekly SUBMITTED + outside-app counts |
| `/ops` | OpsPage | discovery | Discover with **location mode** + max jobs; live run log |
