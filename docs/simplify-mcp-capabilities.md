# Simplify MCP capabilities

Verified from live `npm run mcp:tools` (`docs/simplify-mcp-capabilities.live.json`).

## Official endpoint

- URL: `https://mcp.simplify.jobs/mcp`
- Transport: Streamable HTTP
- Auth: OAuth CIMD (`OAUTH_CLIENT_METADATA_URL`)
- Scopes: `mcp:read mcp:write` (write required for Autopilot)

## Autopilot / `jobs:auto-apply` operations

| Internal operation | Live tool | Notes |
|---|---|---|
| getMatches | `get_my_matches` | Personalized feed; `auto_apply_enabled` gates Autopilot |
| searchJobs | `search_jobs` | Fallback after matches exhaust; driven by `JobSearchCriteria` |
| getTrackerStatus | `get_job_tracker_status` | Skip when `APPLIED` |
| getRequirements | `get_auto_apply_requirements` | Abort if `complete` is false |
| getCredits | `get_auto_apply_credits` | Cap submissions by `available` |
| getSettings | `get_auto_apply_settings` | Pass confirmed settings into submit |
| listResumes | `list_resumes` | Prefer default `resume_id` |
| autoApply | `auto_apply_to_job` | Spends credits; may return `pending_action_token` |
| confirmAction | `confirm_application_action` | Called when pending token is present |

`search_jobs` is optional at tool-resolve time: if missing, Autopilot stops with `feed_exhausted` after matches. Soft-required only for the search fallback phase.

All tools require top-level **`req`** only (`additionalProperties: false`).

## Discovery operations (legacy registry mapping)

Discovery does **not** use Simplify MCP. Legacy name mapping still resolves for `mcp:tools` / tests:

| Internal operation | Live tool |
|---|---|
| getMatches | `get_my_matches` |
| searchJobs | `search_jobs` |
| getJobDetails | `get_job` |
| listTrackers | `list_trackers` |
| getPreferences | `get_preferences` |

## Pagination

- Matches: cursor via `next_cursor`
- Search / trackers: offset via `next_offset` (null when done)
- `limit` max 25; matches `limit` minimum 10

## Job card fields

`id`, `title`, `company`, `locations[]`, `url`, salary fields, `auto_apply_enabled`.

Read schemas expose Simplify listing `url`, not an external employer `applicationUrl`. Autopilot responses may include an Autopilot `application_url` stored after submit.
