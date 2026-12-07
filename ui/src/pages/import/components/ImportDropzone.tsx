import { useId, useRef, useState, type DragEvent, type ChangeEvent } from 'react';

export interface ImportDropzoneProps {
  file: File | null;
  disabled?: boolean;
  onFileChange: (file: File | null) => void;
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

/** Drag-and-drop / click target for a single JSON import file. */
export function ImportDropzone({ file, disabled = false, onFileChange }: ImportDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function acceptFile(next: File | null) {
    if (!next) {
      onFileChange(null);
      return;
    }
    if (!next.name.toLowerCase().endsWith('.json')) {
      onFileChange(null);
      return;
    }
    onFileChange(next);
  }

  function handleDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    if (disabled) return;
    setDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = event.dataTransfer.files?.[0] ?? null;
    acceptFile(dropped);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    acceptFile(event.target.files?.[0] ?? null);
  }

  return (
    <div className="import-dropzone-wrap">
      <label
        htmlFor={inputId}
        className={[
          'import-dropzone',
          dragging ? 'is-dragging' : '',
          file ? 'has-file' : '',
          disabled ? 'is-disabled' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          disabled={disabled}
          className="import-dropzone-input"
          onChange={handleChange}
        />
        {file ? (
          <div className="import-dropzone-file">
            <span className="import-dropzone-name">{file.name}</span>
            <span className="import-dropzone-meta muted">{formatBytes(file.size)}</span>
          </div>
        ) : (
          <div className="import-dropzone-empty">
            <span className="import-dropzone-prompt">Drop a .json file here</span>
            <span className="import-dropzone-hint muted">or click to browse</span>
          </div>
        )}
      </label>
      {file ? (
        <button
          type="button"
          className="import-clear"
          disabled={disabled}
          onClick={() => {
            if (inputRef.current) inputRef.current.value = '';
            onFileChange(null);
          }}
        >
          Clear
        </button>
      ) : null}
    </div>
  );
}
