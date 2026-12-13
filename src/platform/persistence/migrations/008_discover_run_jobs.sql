CREATE TABLE IF NOT EXISTS discover_run_jobs (
  run_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  inserted_at TEXT NOT NULL,
  PRIMARY KEY (run_id, job_id)
);

CREATE INDEX IF NOT EXISTS idx_discover_run_jobs_run_id
  ON discover_run_jobs (run_id, inserted_at);
