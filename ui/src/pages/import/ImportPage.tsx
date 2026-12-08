import { useState } from 'react';
import {
  importJobsFile,
  importUrlsFile,
  type ImportJobsResult,
  type ImportUrlsResult,
} from '../../api';
import { ImportLane } from './components/ImportLane';

const URL_EXAMPLE = `[
  "https://company.com/jobs/123/apply",
  "https://www.linkedin.com/safety/go?url=…"
]`;

const JOBS_EXAMPLE = `[
  {
    "title": "Software Engineer",
    "company": "Acme",
    "applicationUrl": "https://boards.greenhouse.io/acme/jobs/1",
    "location": "Remote",
    "workplaceType": "REMOTE"
  }
]`;

type LaneKind = 'urls' | 'jobs';

export function ImportPage() {
  const [urlFile, setUrlFile] = useState<File | null>(null);
  const [jobsFile, setJobsFile] = useState<File | null>(null);
  const [activeLane, setActiveLane] = useState<LaneKind | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [urlResult, setUrlResult] = useState<ImportUrlsResult | null>(null);
  const [jobsResult, setJobsResult] = useState<ImportJobsResult | null>(null);

  const uploadingUrls = activeLane === 'urls';
  const uploadingJobs = activeLane === 'jobs';

  async function handleUrlUpload() {
    if (!urlFile) {
      setUrlError('Choose a .json file first');
      return;
    }
    setActiveLane('urls');
    setUrlError(null);
    setUrlResult(null);
    try {
      setUrlResult(await importUrlsFile(urlFile));
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setActiveLane(null);
    }
  }

  async function handleJobsUpload() {
    if (!jobsFile) {
      setJobsError('Choose a .json file first');
      return;
    }
    setActiveLane('jobs');
    setJobsError(null);
    setJobsResult(null);
    try {
      setJobsResult(await importJobsFile(jobsFile));
    } catch (err) {
      setJobsError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setActiveLane(null);
    }
  }

  return (
    <div className="import-page">
      <header className="import-hero">
        <h2 className="import-title">Import</h2>
        <p className="import-help">
          Bring jobs into JobScout from a JSON file. Pick the format that matches your
          data — apply URLs only, or full job records.
        </p>
      </header>

      <div className="import-lanes">
        <ImportLane
          title="Apply URL list"
          description={
            <>
              JSON array of URL strings. Same as{' '}
              <code>jobs:import-urls -- --file</code>. Stored as{' '}
              <code>EXTERNAL</code> / <code>PENDING</code>.
            </>
          }
          example={URL_EXAMPLE}
          file={urlFile}
          uploading={uploadingUrls}
          error={urlError}
          resultTitle="URL import summary"
          resultStats={
            urlResult
              ? [
                  { label: 'Read', value: urlResult.read },
                  { label: 'Invalid', value: urlResult.invalid },
                  { label: 'Unique', value: urlResult.unique },
                  { label: 'Inserted', value: urlResult.inserted },
                  { label: 'Rediscovered', value: urlResult.rediscovered },
                ]
              : null
          }
          onFileChange={(file) => {
            setUrlFile(file);
            setUrlResult(null);
            setUrlError(null);
          }}
          onUpload={() => void handleUrlUpload()}
        />

        <ImportLane
          title="Job records"
          description={
            <>
              JSON array of job objects. Required: <code>title</code>, <code>company</code>,{' '}
              <code>applicationUrl</code>. Same as <code>jobs:import-json -- --file</code>.
              Stored as <code>EXTERNAL</code>; id is hashed from the apply URL. Duplicates
              are skipped.
            </>
          }
          example={JOBS_EXAMPLE}
          file={jobsFile}
          uploading={uploadingJobs}
          error={jobsError}
          resultTitle="Job import summary"
          resultStats={
            jobsResult
              ? [
                  { label: 'Read', value: jobsResult.read },
                  { label: 'Invalid', value: jobsResult.invalid },
                  { label: 'Repaired', value: jobsResult.repaired },
                  { label: 'Duplicates', value: jobsResult.duplicates },
                  { label: 'Unique', value: jobsResult.unique },
                  { label: 'Inserted', value: jobsResult.inserted },
                  { label: 'Rediscovered', value: jobsResult.rediscovered },
                ]
              : null
          }
          onFileChange={(file) => {
            setJobsFile(file);
            setJobsResult(null);
            setJobsError(null);
          }}
          onUpload={() => void handleJobsUpload()}
        />
      </div>
    </div>
  );
}
