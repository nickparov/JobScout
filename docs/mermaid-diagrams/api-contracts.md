# API contracts

Request/response contracts for the Express API (`npm run api` / Docker `api` service).

Index and wiring overview: [api-endpoints.md](./api-endpoints.md). Job-object / URL-list import field rules: [JOB_IMPORT_FORMAT.md](./JOB_IMPORT_FORMAT.md).

Global fallback: **500** `{ error: "Internal server error" }`. Default JSON body limit ~100kb except `POST /api/imports/json` (**2mb**).

---

## Shared types

### `JobDto`

```ts
{
  id: string;
  source: string;
  title: string;
  company: string;
  status: string; // DISCOVERED|PENDING|IN_PROGRESS|SUBMITTED|ABORTED|NEEDS_REVIEW|SKIPPED
  location?: string;
  applicationUrl?: string;
  sourceUrl?: string;
  discoveredAt: string; // ISO-8601
  updatedAt: string;    // ISO-8601
  postedAt?: string;    // ISO-8601
}
```

Optional fields are omitted when absent (not `null`).

### Common errors

| Status | Shape | When |
| --- | --- | --- |
| 400 | `{ error: "Invalid request", issues: ZodIssue[] }` | Zod failures on jobs / imports params |
| 400 | `{ error: string }` | Domain/validation messages, AI Zod (joined messages) |
| 404 | `{ error: string, code?: string }` | Missing resource |

---

## Platform

### `GET /health`

| | |
| --- | --- |
| Request | none |
| Success | **200** `{ ok: true }` |

---

## Jobs (`/api/jobs`)

### `GET /api/jobs`

| | |
| --- | --- |
| Query | `page` int ≥1 default `1`; `sortBy` `"status"\|"discoveredAt"` default `"status"`; `sortDir` `"asc"\|"desc"` default `"asc"`; `q` optional string (trim, max 100) |
| Success | **200** `{ items: JobDto[], total: number, page: number, pageSize: number, totalPages: number }` |
| Notes | `pageSize` fixed **50**; list is PENDING + SUBMITTED only |
| Errors | **400** Zod |

### `POST /api/jobs/batch`

| | |
| --- | --- |
| Body | `{ ids: string[] /* 1–50, each min length 1 */, action: "apply"\|"unmark"\|"remove" }` |
| Success | **200** — `remove` → `{ deleted: number }`; else `{ items: JobDto[] }` |
| Errors | **400** Zod; **404** `{ error, code: "JOB_NOT_FOUND" }` (fail-fast, no partial) |

### `DELETE /api/jobs/:id`

| | |
| --- | --- |
| Params | `id: string` (min 1) |
| Success | **204** empty body |
| Errors | **400** Zod; **404** `{ error, code: "JOB_NOT_FOUND" }` |

### `POST /api/jobs/:id/apply`

| | |
| --- | --- |
| Body | none |
| Success | **200** `JobDto` (status → SUBMITTED) |
| Errors | **400** / **404** as above |

### `POST /api/jobs/:id/unmark`

| | |
| --- | --- |
| Body | none |
| Success | **200** `JobDto` (status → PENDING) |
| Errors | **400** / **404** as above |

---

## Imports (`/api/imports`)

Multipart uploads: form field **`file`**, `.json` only, max **2MB**.

### Job-object entry (for `/json-file` and `/json`)

Required: `title`, `company`, `applicationUrl` (absolute `http(s)`).

Optional: `employerRequisitionId`, `location`, `workplaceType` (`REMOTE`\|`HYBRID`\|`ONSITE`), `employmentType`, `salaryMin`/`salaryMax` (finite numbers), `salaryCurrency`, `sponsorshipStatus` (`SUPPORTED`\|`NOT_SUPPORTED`\|`UNKNOWN`), `sourceUrl`, `applicationDestination` (`direct`\|`redirect`\|`listing`), `postedAt`.

System sets `source=EXTERNAL` and `externalId` from the apply URL hash. Full rules: [JOB_IMPORT_FORMAT.md](./JOB_IMPORT_FORMAT.md).

### Import result shapes

```ts
// POST /url-file
{
  read: number;
  invalid: number;
  unique: number;
  inserted: number;
  rediscovered: number;
}

// POST /json-file, POST /json
{
  read: number;
  invalid: number;
  repaired: number;
  duplicates: number;
  unique: number;
  inserted: number;
  rediscovered: number;
  uploadId?: string;
}
```

### `POST /api/imports/url-file`

| | |
| --- | --- |
| Content-Type | `multipart/form-data` — field `file` (JSON **array of URL strings**) |
| Success | **200** URL import result (above) |
| Errors | **400** missing file / invalid JSON / not array / Only .json / Multer |

### `POST /api/imports/json-file`

| | |
| --- | --- |
| Content-Type | `multipart/form-data` — field `file` (JSON **array of job objects**) |
| Success | **200** JSON import result (above); creates upload history |
| Errors | **400** same pattern as url-file |

### `POST /api/imports/json`

| | |
| --- | --- |
| Content-Type | `application/json` (limit **2mb**) |
| Body | JSON **array** of job objects (same schema as `/json-file`) |
| Limits | max **500** entries; upload history label `"json-body"` |
| Success | **200** same as `/json-file` |
| Errors | **400** non-array; over max entries; validation |

### `GET /api/imports`

| | |
| --- | --- |
| Query | `limit` optional number; default **50**; store clamps **1–200** |
| Success | **200** `{ imports: JsonImportUploadSummary[] }` |

```ts
type JsonImportUploadSummary = {
  id: string;
  label: string;
  status: "running" | "completed" | "failed";
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  counters: {
    read: number;
    invalid: number;
    repaired: number;
    duplicates: number;
    unique: number;
    inserted: number;
    rediscovered: number;
  };
  repairBatchSize: number;
  repairConcurrency: number;
  updatedAt: string;
};
```

### `GET /api/imports/:id`

| | |
| --- | --- |
| Success | **200** summary + `events: JsonImportUploadEvent[]` |
| Errors | **404** `{ error: "Import upload not found" }`; **400** Zod |

```ts
type JsonImportUploadEvent = {
  id: string;
  uploadId: string;
  seq: number;
  createdAt: string;
  level: "info" | "warn" | "error";
  step: string;
  eventType: string;
  message: string;
  payload: Record<string, unknown> | null;
};
```

---

## Stats (`/api/stats`)

### `GET /api/stats/submitted`

| | |
| --- | --- |
| Query | `grain` `"day"\|"week"\|"month"` default `"week"`; `anchor` optional `YYYY-MM-DD` (default = Chicago today) |
| Success | **200** period stats |
| Errors | **400** invalid query / invalid day key |

```ts
{
  grain: "day" | "week" | "month";
  anchor: string; // YYYY-MM-DD
  from: string;
  to: string;
  today: string;
  externalToday: number;
  days: { date: string; count: number; external: number }[];
}
```

### `GET /api/stats/weekly`

| | |
| --- | --- |
| Success | **200** `{ days: { date: string; count: number; external: number }[] }` — last 7 Chicago days ending today |

### `POST /api/stats/external`

| | |
| --- | --- |
| Body | `{ value: number /* int 1–500 */, action: "increase"\|"decrease" }` |
| Success | **200** `{ day: string /* YYYY-MM-DD */, count: number }` (decrease floored at 0) |
| Errors | **400** invalid body / range |

---

## Discovers (`/api/discovers`)

### `POST /api/discovers`

| | |
| --- | --- |
| Body | `{ limit?: number /* int 1–5000, default 50 */, locationMode?: "CHICAGO"\|"US_REMOTE"\|"US_HYBRID" /* default CHICAGO */ }` |
| Success | **202** `{ id: string }` (async; work continues in background) |
| Errors | **400** invalid body; **409** `{ error: "A discover run is already in progress" }` |

### `GET /api/discovers`

| | |
| --- | --- |
| Query | `limit` default **50**, capped **1–200** |
| Success | **200** `{ discovers: DiscoverRunSummary[] }` |

```ts
type DiscoverRunSummary = {
  id: string;
  type: "discover";
  status: "running" | "cancelling" | "completed" | "failed";
  startedAt: string;
  finishedAt?: string;
  counters: {
    inserted: number;
    rediscovered: number;
    filteredOut: number;
    duplicates: number;
  };
  error?: string;
  resultStatus?: string;
};
```

### `GET /api/discovers/:id`

| | |
| --- | --- |
| Success | **200** `DiscoverRunSnapshot` |
| Errors | **400** missing id; **404** `{ error: "Discover not found" }` |

```ts
type DiscoverRunSnapshot = {
  id: string;
  type: "discover";
  status: "running" | "cancelling" | "completed" | "failed";
  startedAt: string;
  finishedAt?: string;
  counters: DiscoverRunCounters; // core 4 + optional metrics
  log: string[];                 // capped ~200 lines
  events: {
    id: string;
    seq: number;
    createdAt: string;
    level: "info" | "warn" | "error";
    message: string;
  }[];
  error?: string;
  resultStatus?: string;
  dryRun?: boolean;
  config?: Record<string, unknown>;
};
```

### `POST /api/discovers/:id/cancel`

| | |
| --- | --- |
| Success | **200** `DiscoverRunSnapshot` (returns current snapshot if already not running) |
| Errors | **400** / **404** |

### `GET /api/discovers/:id/jobs`

| | |
| --- | --- |
| Success | **200** `{ items: DiscoverRunInsertedJob[] }` |
| Errors | **400** / **404** |

```ts
type DiscoverRunInsertedJob = {
  id: string;
  title: string;
  company: string;
  status: string;
  location?: string;
  applicationUrl?: string;
  insertedAt: string; // ISO-8601
};
```

---

## AI (`/api/ai`)

### `POST /api/ai/generate/text`

| | |
| --- | --- |
| Body | `{ jobDescription: string /* min 1 */, kind: "cover_letter"\|"welcome_message" }` |
| Success | **200** `{ text: string, kind: "cover_letter"\|"welcome_message" }` |
| Errors | **400** validation; **503** `{ error }` if `OPENAI_API_KEY` missing / generator unavailable; **502** `{ error }` LLM failure |
