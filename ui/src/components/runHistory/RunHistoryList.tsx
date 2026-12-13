import type { RunHistoryListItem } from './types';

type RunHistoryListProps = {
  items: RunHistoryListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  emptyTitle: string;
  emptyHelp: string;
};

/** Sidebar list of past runs with status, time, label, and metrics. */
export function RunHistoryList({
  items,
  selectedId,
  onSelect,
  emptyTitle,
  emptyHelp,
}: RunHistoryListProps) {
  if (items.length === 0) {
    return (
      <div className="run-history-empty">
        <p className="run-history-empty-title">{emptyTitle}</p>
        <p className="muted">{emptyHelp}</p>
      </div>
    );
  }

  return (
    <ul className="run-history-list">
      {items.map((item) => {
        const selected = item.id === selectedId;
        return (
          <li key={item.id}>
            <button
              type="button"
              className={`run-history-list-item${selected ? ' is-selected' : ''}`}
              onClick={() => onSelect(item.id)}
            >
              <span className="run-history-list-top">
                <span
                  className={`run-history-status run-history-status--${item.status}`}
                >
                  {item.statusLabel}
                </span>
                <span className="muted run-history-list-when">
                  {item.startedAtLabel}
                </span>
              </span>
              <span className="run-history-list-label">{item.label}</span>
              <span className="run-history-list-metrics muted">
                {item.metricsLabel}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
