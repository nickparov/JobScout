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
  App --> Discover["/discover DiscoverPage"]

  Jobs --> JobsApi["modules/jobs\nGET/DELETE/POST /api/jobs..."]
  Write --> WritingApi["modules/ai\nPOST /api/ai/generate/text"]
  Import --> ImportApi["modules/imports\nPOST /api/imports/url-file\nPOST /api/imports/json-file"]
  Stats --> StatsApi["modules/stats\nGET /submitted / POST /external"]
  Discover --> DiscoversApi["modules/discovery\nGET/POST /api/discovers"]
```

| Route | Page | Backend module | Purpose |
| --- | --- | --- | --- |
| `/` | redirect | — | Sends to `/jobs` |
| `*` | redirect | — | Unknown paths → `/jobs` |
| `/jobs` | JobsPage | jobs | PENDING / SUBMITTED list; apply / unmark / batch; **polls `GET /api/jobs` every 2s** (silent; pauses when tab hidden or mutation busy) |
| `/write` | WritePage | ai | Paste JD → welcome message or cover letter |
| `/import` | ImportPage | imports | Upload JSON URL array or job objects |
| `/stats` | StatsPage | stats | Period SUBMITTED + outside-app counts (`GET /api/stats/submitted`) |
| `/discover` | DiscoverPage | discovery | Discover with **location mode** + max jobs; live discover log |
