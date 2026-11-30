import type { JobDto, SortDir } from '../../../api';
import { JobRowActions } from './JobRowActions';

type JobsTableProps = {
  items: JobDto[];
  loading: boolean;
  busyId: string | null;
  sortDir: SortDir;
  selectionMode: boolean;
  selectedIds: Set<string>;
  busyBatch: boolean;
  onToggleStatusSort: () => void;
  onToggleSelectAll: () => void;
  onToggleSelect: (id: string) => void;
  onApply: (job: JobDto) => void;
  onUnmark: (job: JobDto) => void;
  onRemove: (job: JobDto) => void;
};

export function JobsTable({
  items,
  loading,
  busyId,
  sortDir,
  selectionMode,
  selectedIds,
  busyBatch,
  onToggleStatusSort,
  onToggleSelectAll,
  onToggleSelect,
  onApply,
  onUnmark,
  onRemove,
}: JobsTableProps) {
  const allSelected =
    items.length > 0 && items.every((job) => selectedIds.has(job.id));
  const someSelected = items.some((job) => selectedIds.has(job.id));
  const colSpan = 4;

  return (
    <div className="table-wrap">
      <table
        className={`jobs-table${selectionMode ? ' is-selecting' : ''}`}
      >
        <thead>
          <tr>
            {selectionMode ? (
              <th className="col-select">
                <input
                  type="checkbox"
                  className="job-select-checkbox"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected && !allSelected;
                  }}
                  onChange={onToggleSelectAll}
                  disabled={busyBatch || items.length === 0}
                  aria-label="Select all jobs on this page"
                />
              </th>
            ) : null}
            <th className="col-company">Company</th>
            <th className="col-url">Apply URL</th>
            <th className="col-status">
              <button
                type="button"
                className="th-sort"
                onClick={onToggleStatusSort}
                aria-label={`Sort by status ${sortDir === 'asc' ? 'descending' : 'ascending'}`}
              >
                Status
                <span className="th-sort-arrow" aria-hidden="true">
                  {sortDir === 'asc' ? '▲' : '▼'}
                </span>
              </button>
            </th>
            {selectionMode ? null : <th className="col-actions">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && !loading ? (
            <tr>
              <td colSpan={colSpan} className="empty">
                No jobs on this page.
              </td>
            </tr>
          ) : (
            items.map((job) => {
              const applied = job.status === 'SUBMITTED';
              const busy = busyId === job.id;
              const selected = selectedIds.has(job.id);
              return (
                <tr
                  key={job.id}
                  className={[
                    applied ? 'row-applied' : '',
                    selected ? 'row-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ') || undefined}
                >
                  {selectionMode ? (
                    <td className="col-select">
                      <input
                        type="checkbox"
                        className="job-select-checkbox"
                        checked={selected}
                        onChange={() => onToggleSelect(job.id)}
                        disabled={busyBatch}
                        aria-label={`Select ${job.company} — ${job.title}`}
                      />
                    </td>
                  ) : null}
                  <td className="col-company">
                    <div className="company">{job.company}</div>
                    <div className="title">{job.title}</div>
                  </td>
                  <td className="url-cell col-url">
                    {job.applicationUrl ? (
                      <a
                        href={job.applicationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={job.applicationUrl}
                      >
                        {job.applicationUrl}
                      </a>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="col-status">
                    <span
                      className={`status status-${job.status.toLowerCase()}`}
                    >
                      {job.status}
                    </span>
                  </td>
                  {selectionMode ? null : (
                    <td className="actions col-actions">
                      <JobRowActions
                        job={job}
                        busy={busy}
                        onApply={onApply}
                        onUnmark={onUnmark}
                        onRemove={onRemove}
                      />
                    </td>
                  )}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
