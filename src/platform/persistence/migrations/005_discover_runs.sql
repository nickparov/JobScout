CREATE TABLE IF NOT EXISTS discover_runs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  dry_run INTEGER NOT NULL DEFAULT 0,
  result_status TEXT,
  error TEXT,
  config_json TEXT,
  counters_json TEXT,
  log_text TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
