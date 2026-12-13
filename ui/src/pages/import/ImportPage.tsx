import { RecentImportRuns } from './components/RecentImportRuns';
import { ImportUploadLanes } from './components/ImportUploadLanes';

export function ImportPage() {
  return (
    <div className="import-page">
      <header className="import-hero">
        <h2 className="import-title">Import</h2>
        <p className="import-help">
          Bring jobs into JobScout from a JSON file. Pick the format that matches your
          data — apply URLs only, or full job records.
        </p>
      </header>

      <ImportUploadLanes />

      <RecentImportRuns />
    </div>
  );
}
