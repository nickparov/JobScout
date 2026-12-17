# API endpoints

Express API (`npm run api` / Docker `api` service) from `platform/http/createHttpApp`, wired by `api-composition-root`.

Routers live in feature modules; the HTTP shell only mounts them.

```mermaid
flowchart TD
  Server["server.ts createApiApp"] --> App["platform createHttpApp"]
  App --> Health["GET /health"]

  App --> JobsR["modules/jobs jobsRouter\n/api/jobs"]
  JobsR --> ListJobs["GET /"]
  JobsR --> BatchJobs["POST /batch"]
  JobsR --> DeleteJob["DELETE /:id"]
  JobsR --> MarkApplied["POST /:id/apply"]
  JobsR --> Unmark["POST /:id/unmark"]

  App --> ImportsR["modules/imports importsRouter\n/api/imports"]
  ImportsR --> UrlFile["POST /url-file"]
  ImportsR --> JsonFile["POST /json-file"]
  ImportsR --> JsonBody["POST /json"]
  ImportsR --> ListImports["GET /"]
  ImportsR --> GetImport["GET /:id"]

  App --> StatsR["modules/stats statsRouter\n/api/stats"]
  StatsR --> Submitted["GET /submitted"]
  StatsR --> Weekly["GET /weekly"]
  StatsR --> External["POST /external"]

  App --> DiscoversR["modules/discovery discoversRouter\n/api/discovers"]
  DiscoversR --> ListDiscovers["GET /"]
  DiscoversR --> StartDiscover["POST /"]
  DiscoversR --> CancelDiscover["POST /:id/cancel"]
  DiscoversR --> DiscoverJobs["GET /:id/jobs"]
  DiscoversR --> GetDiscover["GET /:id"]

  App --> AiR["modules/ai aiRouter\n/api/ai"]
  AiR --> Generate["POST /generate/text"]
```

| Method | Path | Module | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | platform | Liveness `{ ok: true }` |
| `GET` | `/api/jobs` | jobs | Paginated PENDING/SUBMITTED list |
| `POST` | `/api/jobs/batch` | jobs | Batch apply / unmark / delete by job ids |
| `DELETE` | `/api/jobs/:id` | jobs | Delete job |
| `POST` | `/api/jobs/:id/apply` | jobs | Mark SUBMITTED |
| `POST` | `/api/jobs/:id/unmark` | jobs | Back to PENDING |
| `POST` | `/api/imports/url-file` | imports | Multipart JSON URL import |
| `POST` | `/api/imports/json-file` | imports | Multipart JSON job-object import |
| `POST` | `/api/imports/json` | imports | JSON body array of job objects (same pipeline as `/json-file`, max 500) |
| `GET` | `/api/imports` | imports | List import uploads (`{ imports }`) |
| `GET` | `/api/imports/:id` | imports | Import upload detail + events |
| `GET` | `/api/stats/submitted` | stats | Period stats by `grain=day\|week\|month` + optional `anchor=YYYY-MM-DD` (board + outside) |
| `GET` | `/api/stats/weekly` | stats | Last 7 local days SUBMITTED + external counts (compat) |
| `POST` | `/api/stats/external` | stats | Adjust outside-app submissions (`{ value, action: "increase"\|"decrease" }`) |
| `GET` | `/api/discovers` | discovery | List discovers (`{ discovers }`) |
| `POST` | `/api/discovers` | discovery | Start async Discover (`{ limit, locationMode?: CHICAGO\|US_REMOTE\|US_HYBRID }`) |
| `GET` | `/api/discovers/:id` | discovery | Poll discover snapshot |
| `POST` | `/api/discovers/:id/cancel` | discovery | Cancel active discover |
| `GET` | `/api/discovers/:id/jobs` | discovery | Jobs inserted by this discover |
| `POST` | `/api/ai/generate/text` | ai | Cover letter or welcome message (`kind` + `jobDescription`) |

Per-endpoint request/response contracts: [api-contracts.md](./api-contracts.md). Shared persistence types/port: [`platform/job-kernel`](../../src/platform/job-kernel). See [modules-dependencies.md](./modules-dependencies.md).
