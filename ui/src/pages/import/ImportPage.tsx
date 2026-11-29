import { useState } from 'react';
import { importUrlsFile, type ImportUrlsResult } from '../../api';

export function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportUrlsResult | null>(null);

  async function handleUpload() {
    if (!file) {
      setError('Choose a .json file first');
      return;
    }
    setUploading(true);
    setError(null);
    setResult(null);
    try {
      const summary = await importUrlsFile(file);
      setResult(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="import-page">
      <h2 className="import-title">Import apply URLs</h2>
      <p className="import-help">
        Upload a JSON file that is an array of URL strings (same format as{' '}
        <code>jobs:import-urls -- --file</code>).
      </p>

      <div className="import-form">
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setResult(null);
            setError(null);
          }}
        />
        <button
          type="button"
          className="primary"
          disabled={uploading || !file}
          onClick={() => void handleUpload()}
        >
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
      </div>

      {file ? (
        <p className="import-filename muted">Selected: {file.name}</p>
      ) : null}

      {error ? <div className="error">{error}</div> : null}

      {result ? (
        <div className="import-result">
          <h3>Import summary</h3>
          <dl className="import-stats">
            <div>
              <dt>Read</dt>
              <dd>{result.read}</dd>
            </div>
            <div>
              <dt>Invalid</dt>
              <dd>{result.invalid}</dd>
            </div>
            <div>
              <dt>Unique</dt>
              <dd>{result.unique}</dd>
            </div>
            <div>
              <dt>Inserted</dt>
              <dd>{result.inserted}</dd>
            </div>
            <div>
              <dt>Rediscovered</dt>
              <dd>{result.rediscovered}</dd>
            </div>
          </dl>
        </div>
      ) : null}
    </div>
  );
}
