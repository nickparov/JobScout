import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  importJobsFile,
  importUrlsFile,
  type ImportJobsResult,
  type ImportUrlsResult,
} from '../../../api';
import { ImportLane } from './ImportLane';
import type { ImportStat } from './ImportResultSummary';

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

const URL_DESCRIPTION: ReactNode = (
  <>
    JSON array of URL strings. Same as <code>jobs:import-urls -- --file</code>.
    Stored as <code>EXTERNAL</code> / <code>PENDING</code>.
  </>
);

const JOBS_DESCRIPTION: ReactNode = (
  <>
    JSON array of job objects. Required: <code>title</code>, <code>company</code>,{' '}
    <code>applicationUrl</code>. Same as <code>jobs:import-json -- --file</code>.
    Stored as <code>EXTERNAL</code>; id is hashed from the apply URL. Duplicates are
    skipped.
  </>
);

type LaneKind = 'urls' | 'jobs';

type ImportUploadLanesProps = {
  onJobsImported?: (uploadId: string) => void;
};

/** Side-by-side Apply URL list and Job records upload lanes. */
export function ImportUploadLanes({ onJobsImported }: ImportUploadLanesProps) {
  const [urlFile, setUrlFile] = useState<File | null>(null);
  const [jobsFile, setJobsFile] = useState<File | null>(null);
  const [activeLane, setActiveLane] = useState<LaneKind | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [urlResult, setUrlResult] = useState<ImportUrlsResult | null>(null);
  const [jobsResult, setJobsResult] = useState<ImportJobsResult | null>(null);

  const uploadingUrls = activeLane === 'urls';
  const uploadingJobs = activeLane === 'jobs';

  const urlResultStats = useMemo((): ImportStat[] | null => {
    if (!urlResult) return null;
    return [
      { label: 'Read', value: urlResult.read },
      { label: 'Invalid', value: urlResult.invalid },
      { label: 'Unique', value: urlResult.unique },
      { label: 'Inserted', value: urlResult.inserted },
      { label: 'Rediscovered', value: urlResult.rediscovered },
    ];
  }, [urlResult]);

  const jobsResultStats = useMemo((): ImportStat[] | null => {
    if (!jobsResult) return null;
    return [
      { label: 'Read', value: jobsResult.read },
      { label: 'Invalid', value: jobsResult.invalid },
      { label: 'Repaired', value: jobsResult.repaired },
      { label: 'Duplicates', value: jobsResult.duplicates },
      { label: 'Unique', value: jobsResult.unique },
      { label: 'Inserted', value: jobsResult.inserted },
      { label: 'Rediscovered', value: jobsResult.rediscovered },
    ];
  }, [jobsResult]);

  const handleUrlFileChange = useCallback((file: File | null) => {
    setUrlFile(file);
    setUrlResult(null);
    setUrlError(null);
  }, []);

  const handleJobsFileChange = useCallback((file: File | null) => {
    setJobsFile(file);
    setJobsResult(null);
    setJobsError(null);
  }, []);

  const handleUrlUpload = useCallback(async () => {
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
  }, [urlFile]);

  const handleJobsUpload = useCallback(async () => {
    if (!jobsFile) {
      setJobsError('Choose a .json file first');
      return;
    }
    setActiveLane('jobs');
    setJobsError(null);
    setJobsResult(null);
    try {
      const result = await importJobsFile(jobsFile);
      setJobsResult(result);
      if (result.uploadId) {
        onJobsImported?.(result.uploadId);
      }
    } catch (err) {
      setJobsError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setActiveLane(null);
    }
  }, [jobsFile, onJobsImported]);

  const onUrlUploadClick = useCallback(() => {
    void handleUrlUpload();
  }, [handleUrlUpload]);

  const onJobsUploadClick = useCallback(() => {
    void handleJobsUpload();
  }, [handleJobsUpload]);

  return (
    <div className="import-lanes">
      <ImportLane
        title="Apply URL list"
        description={URL_DESCRIPTION}
        example={URL_EXAMPLE}
        file={urlFile}
        uploading={uploadingUrls}
        error={urlError}
        resultTitle="URL import summary"
        resultStats={urlResultStats}
        onFileChange={handleUrlFileChange}
        onUpload={onUrlUploadClick}
      />

      <ImportLane
        title="Job records"
        description={JOBS_DESCRIPTION}
        example={JOBS_EXAMPLE}
        file={jobsFile}
        uploading={uploadingJobs}
        error={jobsError}
        resultTitle="Job import summary"
        resultStats={jobsResultStats}
        onFileChange={handleJobsFileChange}
        onUpload={onJobsUploadClick}
      />
    </div>
  );
}
