import type { ReactNode } from 'react';
import { ImportDropzone } from './ImportDropzone';
import { ImportResultSummary, type ImportStat } from './ImportResultSummary';

export interface ImportLaneProps {
  title: string;
  description: ReactNode;
  example: string;
  file: File | null;
  uploading: boolean;
  error: string | null;
  resultTitle?: string;
  resultStats?: ImportStat[] | null;
  onFileChange: (file: File | null) => void;
  onUpload: () => void;
}

/** One import path: format hint, dropzone, upload action, and optional summary. */
export function ImportLane({
  title,
  description,
  example,
  file,
  uploading,
  error,
  resultTitle,
  resultStats,
  onFileChange,
  onUpload,
}: ImportLaneProps) {
  return (
    <section className="import-lane">
      <header className="import-lane-header">
        <h3 className="import-lane-title">{title}</h3>
        <p className="import-lane-desc">{description}</p>
      </header>

      <pre className="import-example" tabIndex={0}>
        <code>{example}</code>
      </pre>

      <ImportDropzone file={file} disabled={uploading} onFileChange={onFileChange} />

      <div className="import-lane-actions">
        <button
          type="button"
          className="primary"
          disabled={uploading || !file}
          onClick={onUpload}
        >
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
      </div>

      {error ? <div className="error import-lane-error">{error}</div> : null}

      {resultStats && resultTitle ? (
        <ImportResultSummary title={resultTitle} stats={resultStats} />
      ) : null}
    </section>
  );
}
