# Job import JSON formats

JobScout accepts two JSON upload shapes via the Import page, HTTP API, or CLI:

| Format | CLI | API | Use case |
| --- | --- | --- | --- |
| URL list | `npm run jobs:import-urls -- --file path/to/urls.json` | `POST /api/imports/url-file` | Apply-link only |
| Job objects | `npm run jobs:import-json -- --file path/to/jobs.json` | `POST /api/imports/json-file` (multipart) or `POST /api/imports/json` (JSON body array) | Full job payload |

Companion capture: [JobScout Extension](https://github.com/nickparov/JobScoutExtension).

Root rule for both: the payload must be a **JSON array**. A bare object or non-array root is rejected.

`POST /api/imports/json` accepts the same job-object array as the request body (`Content-Type: application/json`, max **500** entries, **2MB** body). It runs the same parse → repair → dedupe → upsert pipeline as `/json-file` and records upload history with label `json-body`.

Shared URL rules:

- Values must be absolute `http://` or `https://` URLs.
- LinkedIn `https://www.linkedin.com/safety/go/?url=…` wrappers are unwrapped to the nested destination.
- `externalId` is always derived as a truncated SHA-256 of the final apply URL (do not send your own).
- `source` is always stored as `EXTERNAL` (do not send ATS sources; they are ignored on job-object import).

---

## 1. URL list (`jobs:import-urls`)

### Shape

```json
[
  "https://boards.greenhouse.io/acme/jobs/123",
  "https://jobs.lever.co/acme/abcd-efgh/apply"
]
```

### Rules

- Every element must be a **string** URL.
- Non-strings and unparseable URLs are counted as `invalid` and skipped.
- Duplicate apply URLs (after normalize/unwrap) are collapsed in-file; only the first is kept.
- Each inserted row uses:
  - `title`: `"Imported job"`
  - `company`: inferred from the URL host/path when possible
  - `applicationDestination`: `redirect` if LinkedIn was unwrapped, else `direct`
  - status: typically `PENDING` when an apply URL is present

### Example (minimal)

```json
[
  "https://job-boards.greenhouse.io/affirm/jobs/8208580003"
]
```

---

## 2. Job objects (`jobs:import-json`)

### Shape

```json
[
  {
    "title": "Software Engineer",
    "company": "Acme",
    "applicationUrl": "https://jobs.example.com/apply/123",
    "location": "San Francisco, CA",
    "workplaceType": "HYBRID",
    "employmentType": "Full-time",
    "salaryMin": 140000,
    "salaryMax": 180000,
    "salaryCurrency": "USD",
    "sponsorshipStatus": "UNKNOWN",
    "sourceUrl": "https://jobs.example.com/listing/123",
    "applicationDestination": "direct",
    "postedAt": "2026-03-01T00:00:00.000Z",
    "employerRequisitionId": "REQ-42"
  }
]
```

### Required fields

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string | Non-empty after trim |
| `company` | string | Non-empty after trim |
| `applicationUrl` | string | Non-empty absolute `http(s)` URL |

Missing any required field rejects that entry (other entries still process).

### Optional fields

| Field | Type | Allowed values / notes |
| --- | --- | --- |
| `employerRequisitionId` | string | |
| `location` | string | |
| `workplaceType` | string | `REMOTE` \| `HYBRID` \| `ONSITE` |
| `employmentType` | string | Free text |
| `salaryMin` | number | Finite number |
| `salaryMax` | number | Finite number |
| `salaryCurrency` | string | e.g. `USD` |
| `sponsorshipStatus` | string | `SUPPORTED` \| `NOT_SUPPORTED` \| `UNKNOWN` |
| `sourceUrl` | string | Absolute `http(s)` URL |
| `applicationDestination` | string | `direct` \| `redirect` \| `listing` |
| `postedAt` | string | Parseable date (ISO-8601 recommended) |

### System-assigned / ignored fields

Do **not** rely on these in the file; importer overwrites or ignores them:

- `source` → always `EXTERNAL`
- `externalId` → hash of normalized `applicationUrl`
- `id`, `status`, `discoveredAt`, `updatedAt` → system-owned
- `status` after import: `PENDING` if `applicationUrl` is present, else `DISCOVERED`

If LinkedIn unwrap happens and `applicationDestination` is omitted, destination defaults to `redirect`.

### Validation behavior

- Entries that parse cleanly go into the **passed** set immediately.
- Improper entries (schema/value failures) go through an optional **post-import repair pipeline** when OpenAI is configured (`OPENAI_API_KEY`).
  - First step: batched LLM structured repair (max 30 rows per call).
  - The model may correct obvious enum/value mismatches (e.g. `AVAILABLE` → `SUPPORTED`) but **must not invent** missing required fields.
  - Completely off-schema rows are omitted from the fixed batch and remain `invalid`.
  - Successfully repaired rows are counted as `repaired` and merged with the passed set before dedupe/upsert.
- Without OpenAI configured, improper entries stay `invalid` (same as before).
- In-file duplicates (same apply URL / dedupe keys) are counted as `duplicates` and not inserted again.
- Enum / type mismatches that cannot be repaired reject the entry. Examples:
  - `sponsorshipStatus: "AVAILABLE"` → repairable to `SUPPORTED` when LLM is on
  - `workplaceType: "SPACE"` → invalid unless mapped to a real enum
  - `postedAt: "not-a-date"` → invalid
  - `salaryMin: "140k"` → invalid (must be a JSON number)

### Minimal valid object

```json
[
  {
    "title": "Software Engineer",
    "company": "Acme",
    "applicationUrl": "https://jobs.example.com/apply/123"
  }
]
```

---

## Choosing a format

- Use **URL list** when you only have apply links.
- Use **job objects** when you have title/company and richer metadata (extension export, curated lists).

For job objects from external tools, prefer JobScout enums up front (`AVAILABLE` → `SUPPORTED`, unknown → `UNKNOWN`, etc.). When OpenAI is configured, common mismatches may be auto-normalized on import.
