import type { JsonImportUploadSummary } from '../infrastructure/importUploadsApi';
import { formatUploadWhen, uploadStatusLabel } from '../application/formatUpload';

type UploadListProps = {
  items: JsonImportUploadSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

export function UploadList({ items, selectedId, onSelect }: UploadListProps) {
  if (items.length === 0) {
    return (
      <div className="import-debug-empty">
        <p className="import-debug-empty-title">No imports yet</p>
        <p className="muted">Run a JSON job import to see upload traces here.</p>
      </div>
    );
  }

  return (
    <ul className="import-debug-list">
      {items.map((item) => {
        const selected = item.id === selectedId;
        return (
          <li key={item.id}>
            <button
              type="button"
              className={`import-debug-list-item${selected ? ' is-selected' : ''}`}
              onClick={() => onSelect(item.id)}
            >
              <span className="import-debug-list-top">
                <span
                  className={`import-debug-status import-debug-status--${item.status}`}
                >
                  {uploadStatusLabel(item.status)}
                </span>
                <span className="muted import-debug-list-when">
                  {formatUploadWhen(item.startedAt)}
                </span>
              </span>
              <span className="import-debug-list-label">{item.label}</span>
              <span className="import-debug-list-metrics muted">
                read {item.counters.read} · repaired {item.counters.repaired} ·
                invalid {item.counters.invalid}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
