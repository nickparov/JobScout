CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    external_id TEXT,

    title TEXT NOT NULL,
    company TEXT NOT NULL,
    location TEXT,
    workplace_type TEXT,

    employment_type TEXT,
    salary_min REAL,
    salary_max REAL,
    salary_currency TEXT,
    sponsorship_status TEXT,

    source_url TEXT,
    application_url TEXT,

    posted_at TEXT,
    status TEXT NOT NULL,
    discovered_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    UNIQUE(source, external_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_apply_url
ON jobs(application_url)
WHERE application_url IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_jobs_status
ON jobs(status);

CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
);
