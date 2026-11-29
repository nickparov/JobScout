CREATE TABLE IF NOT EXISTS application_attempts (
    id TEXT PRIMARY KEY,
    job_id TEXT,
    application_url TEXT NOT NULL,
    status TEXT NOT NULL,
    last_state TEXT,
    reason TEXT,
    started_at TEXT NOT NULL,
    completed_at TEXT,
    submission_intent_at TEXT,
    confirmation TEXT,
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_application_attempts_url
ON application_attempts(application_url);

CREATE INDEX IF NOT EXISTS idx_application_attempts_status
ON application_attempts(status);
