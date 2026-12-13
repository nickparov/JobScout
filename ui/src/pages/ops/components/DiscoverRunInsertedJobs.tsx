import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { loadDiscoverRunInsertedJobs } from '../infrastructure/discoverRunsApi';
import { formatDiscoverRunWhen } from '../hooks/formatDiscoverRun';

type DiscoverRunInsertedJobsProps = {
  runId: string;
  /** Poll only while the discover run is still in progress. */
  isLive: boolean;
};

/** Jobs newly inserted by the focused discover run (react-query owned). */
export function DiscoverRunInsertedJobs({
  runId,
  isLive,
}: DiscoverRunInsertedJobsProps) {
  const query = useQuery({
    queryKey: ['discover-run-jobs', runId],
    queryFn: () => loadDiscoverRunInsertedJobs(runId),
    enabled: Boolean(runId),
    refetchInterval: isLive ? 1000 : false,
  });

  const items = query.data ?? [];

  return (
    <section className="ops-inserted-jobs">
      <header className="ops-inserted-jobs-header">
        <div>
          <h4 className="ops-inserted-jobs-title">Inserted jobs</h4>
          <p className="muted ops-inserted-jobs-help">
            Jobs this run wrote as new rows. Open the Jobs board to manage them.
          </p>
        </div>
        <div className="ops-inserted-jobs-actions">
          <span className="muted">{items.length} jobs</span>
          <Link className="ghost" to="/jobs">
            Open Jobs
          </Link>
        </div>
      </header>

      {query.isLoading ? <p className="muted">Loading inserted jobs…</p> : null}
      {query.isError ? (
        <div className="error">
          {query.error instanceof Error
            ? query.error.message
            : 'Failed to load inserted jobs'}
        </div>
      ) : null}

      {!query.isLoading && !query.isError && items.length === 0 ? (
        <p className="muted">No new jobs inserted for this run yet.</p>
      ) : null}

      {items.length > 0 ? (
        <ul className="ops-inserted-jobs-list">
          {items.map((job) => (
            <li key={job.id} className="ops-inserted-jobs-item">
              <div className="ops-inserted-jobs-item-main">
                <span className="ops-inserted-jobs-item-title">{job.title}</span>
                <span className="muted">
                  {job.company}
                  {job.location ? ` · ${job.location}` : ''}
                </span>
              </div>
              <div className="ops-inserted-jobs-item-meta muted">
                <span className="ops-inserted-jobs-status">{job.status}</span>
                <span>{formatDiscoverRunWhen(job.insertedAt)}</span>
                <code className="ops-inserted-jobs-id">{job.id}</code>
                {job.applicationUrl ? (
                  <a
                    href={job.applicationUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Apply URL
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
