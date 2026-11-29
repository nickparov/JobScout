# API endpoints

Express jobs board API (`npm run api` / Docker `api` service) from `createHttpApp`.

```mermaid
flowchart TD
  Server["server.ts createApiApp"] --> App["createHttpApp"]
  App --> Health["GET /health"]

  App --> JobsR["/api/jobs"]
  JobsR --> ListJobs["GET /"]
  JobsR --> ImportUrls["POST /import-urls"]
  JobsR --> DeleteJob["DELETE /:id"]
  JobsR --> MarkApplied["POST /:id/apply"]
  JobsR --> Unmark["POST /:id/unmark"]

  App --> StatsR["/api/stats"]
  StatsR --> Weekly["GET /submitted-weekly"]

  App --> RunsR["/api/runs"]
  RunsR --> StartDiscover["POST /discover"]
  RunsR --> GetRun["GET /:id"]

  App --> WritingR["/api/writing"]
  WritingR --> Generate["POST /generate"]
```

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness `{ ok: true }` |
| `GET` | `/api/jobs` | Paginated PENDING/SUBMITTED list |
| `POST` | `/api/jobs/import-urls` | Multipart JSON URL import |
| `DELETE` | `/api/jobs/:id` | Delete job |
| `POST` | `/api/jobs/:id/apply` | Mark SUBMITTED |
| `POST` | `/api/jobs/:id/unmark` | Back to PENDING |
| `GET` | `/api/stats/submitted-weekly` | Last 7 local days SUBMITTED counts |
| `POST` | `/api/runs/discover` | Start async Discover run |
| `GET` | `/api/runs/:id` | Poll Discover run snapshot |
| `POST` | `/api/writing/generate` | Cover letter or welcome message (`kind` + `jobDescription`) |
