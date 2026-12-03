CREATE TABLE IF NOT EXISTS external_submission_days (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0)
);
