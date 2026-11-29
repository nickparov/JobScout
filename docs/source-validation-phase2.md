# Phase 2 source validation report

Live PoCs run 2026-11-28. Credentials redacted. No paid subscriptions added.

| Candidate | Outcome | Access method | URL quality | Sample | Registered |
| --- | --- | --- | --- | --- | --- |
| JobsEveryHour | REJECTED | Free JSON feeds (`/api/v1/{skills,remote,locations,companies}/*.json`) — HTTP 200 | Feed `url` is JEH listing only; employer apply appears only in HTML job pages (not documented API fields). Brief requires usable employer/application path without inventing scrapers. | react feed: 30 jobs / total 10242 | No |
| Headcount Labs | BLOCKED | `https://api.headcountlabs.com/v1/jobs` — HTTP 401 `missing_api_key` | N/A until Bearer key available | — | No |
| Workday | QUALIFIED | Public CXS POST `{host}/wday/cxs/{tenant}/{site}/jobs`; detail GET `.../job/{externalPath}` | Employer career-site `externalUrl` (direct Workday posting) | nvidia: 1691; adobe: 106; salesforce: 571 | Yes |
| Workable | QUALIFIED | Public search `https://jobs.workable.com/api/v1/jobs`; detail by id | `url` on jobs.workable.com (ATS-hosted apply flow). `linkoutUrl` often null in samples. | search “react engineer” US: 20/page, total 136 | Yes |
| Rippling | QUALIFIED | Public `https://ats.rippling.com/api/v2/board/{slug}/jobs` | Job `url` on ats.rippling.com (employer board apply) | rippling: 20+/page; shippo: 3; branch: 26 | Yes |
| The Stack | REJECTED | jobs.trythestack.co returns HTML; Cloudflare challenge on trythestack.co; no public JSON API found | N/A | — | No |
| BambooHR | REJECTED | `*.bamboohr.com/careers/list` redirects to marketing HTML; no stable public JSON careers API verified | N/A | — | No |
| Pinpoint | REJECTED | `*.pinpointhq.com/postings.json` and api.pinpointhq.com — 404 for tried slugs; no verified public feed | N/A | — | No |

## Notes

- Headcount Labs documented API is solid but requires `HEADCOUNTLABS_API_KEY` (not present). Re-qualify when a key exists.
- JobsEveryHour fair-use: ≤1 fetch/hour per feed; link-back. Revisit only if API exposes employer apply URLs.
- Workday board seed uses `host` + `careerSite` + tenant `boardIdentifier` (≥2 verified: nvidia, adobe, salesforce).
- Widget endpoint `apply.workable.com/api/v1/widget/accounts/{slug}` returned empty `jobs` for many well-known brands; search API used instead.

## Final adapter pool

- **Previous:** 7 (Greenhouse, Lever, Ashby, Himalayas, SmartRecruiters, Recruitee, Jobicy) — Adzuna removed (credential-gated)
- **Added:** 3 (Workday, Workable, Rippling)
- **Total registered:** 10
- **Env vars added:** none (no credentialed new sources)
- **Blocked prerequisites:** `HEADCOUNTLABS_API_KEY` for Headcount Labs
