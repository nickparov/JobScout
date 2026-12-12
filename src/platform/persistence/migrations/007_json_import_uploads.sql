CREATE TABLE IF NOT EXISTS json_import_uploads (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  error TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  invalid INTEGER NOT NULL DEFAULT 0,
  repaired INTEGER NOT NULL DEFAULT 0,
  duplicates INTEGER NOT NULL DEFAULT 0,
  unique_count INTEGER NOT NULL DEFAULT 0,
  inserted INTEGER NOT NULL DEFAULT 0,
  rediscovered INTEGER NOT NULL DEFAULT 0,
  repair_batch_size INTEGER NOT NULL DEFAULT 5,
  repair_concurrency INTEGER NOT NULL DEFAULT 4,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS json_import_upload_events (
  id TEXT PRIMARY KEY,
  upload_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  level TEXT NOT NULL,
  step TEXT NOT NULL,
  event_type TEXT NOT NULL,
  message TEXT NOT NULL,
  payload_json TEXT,
  FOREIGN KEY (upload_id) REFERENCES json_import_uploads(id)
);

CREATE INDEX IF NOT EXISTS json_import_upload_events_upload_seq
  ON json_import_upload_events (upload_id, seq);
