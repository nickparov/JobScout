import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { errorToastStore } from '../../../components/errorToast/errorToastStore';
import {
  importRepository,
  type ImportJobsResult,
  type ImportUrlsResult,
} from '../../../infrastructure/ImportRepository';
import { ImportOption } from './ImportOption';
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

/** Side-by-side Apply URL list and Job records upload options. */
export function ImportUploadOptions() {
  const queryClient = useQueryClient();
  const [urlFile, setUrlFile] = useState<File | null>(null);
  const [jobsFile, setJobsFile] = useState<File | null>(null);
  const [urlResult, setUrlResult] = useState<ImportUrlsResult | null>(null);
  const [jobsResult, setJobsResult] = useState<ImportJobsResult | null>(null);

  const urlUpload = useMutation({
    mutationFn: (file: File) => importRepository.uploadUrlFile(file),
    onSuccess: (result) => {
      setUrlResult(result);
    },
  });

  const jsonUpload = useMutation({
    mutationFn: (file: File) => importRepository.uploadJsonFile(file),
    onSuccess: (result) => {
      setJobsResult(result);
      void queryClient.invalidateQueries({ queryKey: ['imports'] });
    },
  });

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

  const handleUrlFileChange = useCallback(
    (file: File | null) => {
      setUrlFile(file);
      setUrlResult(null);
      urlUpload.reset();
    },
    [urlUpload]
  );

  const handleJobsFileChange = useCallback(
    (file: File | null) => {
      setJobsFile(file);
      setJobsResult(null);
      jsonUpload.reset();
    },
    [jsonUpload]
  );

  return (
    <div className="import-lanes">
      <ImportOption
        title="Apply URL list"
        description={URL_DESCRIPTION}
        example={URL_EXAMPLE}
        file={urlFile}
        uploading={urlUpload.isPending}
        resultTitle="URL import summary"
        resultStats={urlResultStats}
        onFileChange={handleUrlFileChange}
        onUpload={() => {
          if (!urlFile) {
            errorToastStore.showError('Choose a .json file first');
            return;
          }
          setUrlResult(null);
          urlUpload.mutate(urlFile);
        }}
      />

      <ImportOption
        title="Job records"
        description={JOBS_DESCRIPTION}
        example={JOBS_EXAMPLE}
        file={jobsFile}
        uploading={jsonUpload.isPending}
        resultTitle="Job import summary"
        resultStats={jobsResultStats}
        onFileChange={handleJobsFileChange}
        onUpload={() => {
          if (!jobsFile) {
            errorToastStore.showError('Choose a .json file first');
            return;
          }
          setJobsResult(null);
          jsonUpload.mutate(jobsFile);
        }}
      />
    </div>
  );
}
