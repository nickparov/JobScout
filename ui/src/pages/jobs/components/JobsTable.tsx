import type { JobDto, SortDir } from '../../../infrastructure/JobRepository';
import { formatJobUpdatedAt } from '../hooks/formatJobUpdatedAt';
import { useRowDoubleClickSelect } from '../hooks/useRowDoubleClickSelect';
import { JobRowActions } from './JobRowActions';

type JobsTableProps = {
  items: JobDto[];
  loading: boolean;
  busyId: string | null;
  sortDir: SortDir;
  selectedIds: Set<string>;
  busyBatch: boolean;
  onToggleStatusSort: () => void;
  onToggleSelectAll: () => void;
  onToggleSelect: (id: string) => void;
  onSelect: (id: string) => void;
  onApply: (job: JobDto) => void;
  onCopy: (job: JobDto) => void;
  onMark: (job: JobDto) => void;
  onUnmark: (job: JobDto) => void;
  onRemove: (job: JobDto) => void;
};

export function JobsTable({
  items,
  loading,
  busyId,
  sortDir,
  selectedIds,
  busyBatch,
  onToggleStatusSort,
  onToggleSelectAll,
  onToggleSelect,
  onSelect,
  onApply,
  onCopy,
  onMark,
  onUnmark,
  onRemove,
}: JobsTableProps) {
  const allSelected =
    items.length > 0 && items.every((job) => selectedIds.has(job.id));
  const someSelected = items.some((job) => selectedIds.has(job.id));
  const colSpan = 6;
  const handleRowClick = useRowDoubleClickSelect(onSelect);

  return (
    <div className="jobs-table-wrap">
      <table className="jobs-table">
        <thead>
          <tr>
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
            <th className="col-updated">Updated</th>
            <th className="col-actions">Actions</th>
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
                    'jobs-row',
                    applied ? 'row-applied' : '',
                    selected ? 'row-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={(event) => handleRowClick(job.id, event)}
                >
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
                  <td className="col-updated">
                    <time dateTime={job.updatedAt}>
                      {formatJobUpdatedAt(job.updatedAt)}
                    </time>
                  </td>
                  <td className="actions col-actions">
                    <JobRowActions
                      job={job}
                      busy={busy || busyBatch}
                      onApply={onApply}
                      onCopy={onCopy}
                      onMark={onMark}
                      onUnmark={onUnmark}
                      onRemove={onRemove}
                    />
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
