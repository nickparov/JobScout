import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { discoverRepository } from '../../../infrastructure/DiscoverRepository';
import { formatDiscoverWhen } from '../hooks/formatDiscover';

type DiscoverInsertedJobsProps = {
  discoverId: string;
  /** Poll only while the discover is still in progress. */
  isLive: boolean;
};

/** Jobs newly inserted by the focused discover (react-query owned). */
export function DiscoverInsertedJobs({
  discoverId,
  isLive,
}: DiscoverInsertedJobsProps) {
  const query = useQuery({
    queryKey: ['discovers', discoverId, 'jobs'],
    queryFn: () => discoverRepository.listInsertedJobs(discoverId),
    enabled: Boolean(discoverId),
    refetchInterval: isLive ? 1000 : false,
  });

  const items = query.data ?? [];

  return (
    <section className="ops-inserted-jobs">
      <header className="ops-inserted-jobs-header">
        <div>
          <h4 className="ops-inserted-jobs-title">Inserted jobs</h4>
          <p className="muted ops-inserted-jobs-help">
            Jobs this discover wrote as new rows. Open the Jobs board to manage
            them.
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

      {!query.isLoading && !query.isError && items.length === 0 ? (
        <p className="muted">No new jobs inserted for this discover yet.</p>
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
                <span>{formatDiscoverWhen(job.insertedAt)}</span>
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
