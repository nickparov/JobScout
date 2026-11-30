# API endpoints

Express jobs board API (`npm run api` / Docker `api` service) from `createHttpApp`.

```mermaid
flowchart TD
  Server["server.ts createApiApp"] --> App["createHttpApp"]
  App --> Health["GET /health"]

  App --> JobsR["/api/jobs"]
  JobsR --> ListJobs["GET /"]
  JobsR --> ImportUrls["POST /import-urls"]
  JobsR --> BatchJobs["POST /batch"]
  JobsR --> DeleteJob["DELETE /:id"]
  JobsR --> MarkApplied["POST /:id/apply"]
  JobsR --> Unmark["POST /:id/unmark"]

  App --> StatsR["/api/stats"]
  StatsR --> Weekly["GET /submitted-weekly"]

  App --> RunsR["/api/runs"]
  RunsR --> StartDiscover["POST /discover"]
  RunsR --> AgentDefaults["GET /discover-agent/defaults"]
  RunsR --> StartAgent["POST /discover-agent"]
  RunsR --> ActiveRun["GET /active/current"]
  RunsR --> CancelRun["POST /:id/cancel"]
  RunsR --> GetRun["GET /:id"]

  App --> WritingR["/api/writing"]
  WritingR --> Generate["POST /generate"]
```

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness `{ ok: true }` |
| `GET` | `/api/jobs` | Paginated PENDING/SUBMITTED list |
| `POST` | `/api/jobs/import-urls` | Multipart JSON URL import |
| `POST` | `/api/jobs/batch` | Batch apply / unmark / delete by job ids |
| `DELETE` | `/api/jobs/:id` | Delete job |
| `POST` | `/api/jobs/:id/apply` | Mark SUBMITTED |
| `POST` | `/api/jobs/:id/unmark` | Back to PENDING |
| `GET` | `/api/stats/submitted-weekly` | Last 7 local days SUBMITTED counts |
| `POST` | `/api/runs/discover` | Start async Discover run |
| `GET` | `/api/runs/discover-agent/defaults` | Shared agent budget defaults |
| `POST` | `/api/runs/discover-agent` | Start async agentic discovery (requires OpenAI) |
| `GET` | `/api/runs/active/current` | Active run snapshot if any |
| `POST` | `/api/runs/:id/cancel` | Cancel active run |
| `GET` | `/api/runs/:id` | Poll run snapshot |
| `POST` | `/api/writing/generate` | Cover letter or welcome message (`kind` + `jobDescription`) |
