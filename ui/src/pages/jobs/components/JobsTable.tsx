import type { JobDto, SortDir } from '../../../api';
import { JobRowActions } from './JobRowActions';

type JobsTableProps = {
  items: JobDto[];
  loading: boolean;
  busyId: string | null;
  sortDir: SortDir;
  onToggleStatusSort: () => void;
  onApply: (job: JobDto) => void;
  onUnmark: (job: JobDto) => void;
  onRemove: (job: JobDto) => void;
};

export function JobsTable({
  items,
  loading,
  busyId,
  sortDir,
  onToggleStatusSort,
  onApply,
  onUnmark,
  onRemove,
}: JobsTableProps) {
  return (
    <div className="table-wrap">
      <table className="jobs-table">
        <thead>
          <tr>
            <th>Company</th>
            <th>Apply URL</th>
            <th>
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
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && !loading ? (
            <tr>
              <td colSpan={4} className="empty">
                No jobs on this page.
              </td>
            </tr>
          ) : (
            items.map((job) => {
              const applied = job.status === 'SUBMITTED';
              const busy = busyId === job.id;
              return (
                <tr
                  key={job.id}
                  className={applied ? 'row-applied' : undefined}
                >
                  <td>
                    <div className="company">{job.company}</div>
                    <div className="title">{job.title}</div>
                  </td>
                  <td className="url-cell">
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
                  <td>
                    <span
                      className={`status status-${job.status.toLowerCase()}`}
                    >
                      {job.status}
                    </span>
                  </td>
                  <td className="actions">
                    <JobRowActions
                      job={job}
                      busy={busy}
                      onApply={onApply}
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
