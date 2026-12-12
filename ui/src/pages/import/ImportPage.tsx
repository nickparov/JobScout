import { useCallback, useState } from 'react';
import { ImportHistoryPanel } from './components/ImportHistoryPanel';
import { ImportUploadLanes } from './components/ImportUploadLanes';

export function ImportPage() {
  const [focusUploadId, setFocusUploadId] = useState<string | null>(null);

  const handleJobsImported = useCallback((uploadId: string) => {
    setFocusUploadId(uploadId);
  }, []);

  return (
    <div className="import-page">
      <header className="import-hero">
        <h2 className="import-title">Import</h2>
        <p className="import-help">
          Bring jobs into JobScout from a JSON file. Pick the format that matches your
          data — apply URLs only, or full job records.
        </p>
      </header>

      <ImportUploadLanes onJobsImported={handleJobsImported} />

      <ImportHistoryPanel focusUploadId={focusUploadId} />
    </div>
  );
}
