# API endpoints

Express API (`npm run api` / Docker `api` service) from `platform/http/createHttpApp`, wired by `api-composition-root`.

Routers live in feature modules; the HTTP shell only mounts them.

```mermaid
flowchart TD
  Server["server.ts createApiApp"] --> App["platform createHttpApp"]
  App --> Health["GET /health"]

  App --> JobsR["modules/jobs jobsRouter\n/api/jobs"]
  JobsR --> ListJobs["GET /"]
  JobsR --> ImportUrls["POST /import-urls"]
  JobsR --> ImportJobs["POST /import-jobs"]
  JobsR --> BatchJobs["POST /batch"]
  JobsR --> DeleteJob["DELETE /:id"]
  JobsR --> MarkApplied["POST /:id/apply"]
  JobsR --> Unmark["POST /:id/unmark"]

  App --> StatsR["modules/stats statsRouter\n/api/stats"]
  StatsR --> Weekly["GET /submitted-weekly"]
  StatsR --> ExtInc["POST /external-submissions/increase"]
  StatsR --> ExtDec["POST /external-submissions/decrease"]

  App --> RunsR["modules/discovery runsRouter\n/api/runs"]
  RunsR --> StartDiscover["POST /discover"]
  RunsR --> ActiveRun["GET /active/current"]
  RunsR --> CancelRun["POST /:id/cancel"]
  RunsR --> GetRun["GET /:id"]

  App --> WritingR["modules/ai writingRouter\n/api/writing"]
  WritingR --> Generate["POST /generate"]
```

| Method | Path | Module | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | platform | Liveness `{ ok: true }` |
| `GET` | `/api/jobs` | jobs | Paginated PENDING/SUBMITTED list |
| `POST` | `/api/jobs/import-urls` | jobs | Multipart JSON URL import |
| `POST` | `/api/jobs/import-jobs` | jobs | Multipart JSON job-object import |
| `POST` | `/api/jobs/batch` | jobs | Batch apply / unmark / delete by job ids |
| `DELETE` | `/api/jobs/:id` | jobs | Delete job |
| `POST` | `/api/jobs/:id/apply` | jobs | Mark SUBMITTED |
| `POST` | `/api/jobs/:id/unmark` | jobs | Back to PENDING |
| `GET` | `/api/stats/submitted-weekly` | stats | Last 7 local days SUBMITTED + external counts |
| `POST` | `/api/stats/external-submissions/increase` | stats | Add outside-app submissions (`{ count }`) |
| `POST` | `/api/stats/external-submissions/decrease` | stats | Subtract outside-app submissions (`{ count }`, floor 0) |
| `POST` | `/api/runs/discover` | discovery | Start async Discover (`{ limit, locationMode?: CHICAGO\|US_REMOTE\|US_HYBRID }`) |
| `GET` | `/api/runs/active/current` | discovery | Active run snapshot if any |
| `POST` | `/api/runs/:id/cancel` | discovery | Cancel active run |
| `GET` | `/api/runs/:id` | discovery | Poll run snapshot |
| `POST` | `/api/writing/generate` | ai | Cover letter or welcome message (`kind` + `jobDescription`) |

Shared persistence types/port: [`platform/job-kernel`](../../src/platform/job-kernel). See [modules-dependencies.md](./modules-dependencies.md).
