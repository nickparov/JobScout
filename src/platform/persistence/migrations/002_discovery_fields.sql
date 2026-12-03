ALTER TABLE jobs ADD COLUMN employer_requisition_id TEXT;
ALTER TABLE jobs ADD COLUMN application_destination TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_requisition_id
ON jobs(employer_requisition_id)
WHERE employer_requisition_id IS NOT NULL;
