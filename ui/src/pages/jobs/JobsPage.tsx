import { useCallback, useEffect, useState } from 'react';
import {
  deleteJob,
  fetchJobsPage,
  markApplied,
  unmarkPending,
  type JobDto,
  type SortDir,
} from '../../api';
import { JobsTable } from './components/JobsTable';
import { ReloadIcon } from './components/ReloadIcon';

export function JobsPage() {
  const [items, setItems] = useState<JobDto[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchJobsPage({
        page,
        sortBy: 'status',
        sortDir,
      });
      setItems(result.items);
      setTotal(result.total);
      setTotalPages(result.totalPages);
      if (result.page !== page) setPage(result.page);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
  }, [page, sortDir]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleApply(job: JobDto) {
    if (job.applicationUrl) {
      window.open(job.applicationUrl, '_blank', 'noopener,noreferrer');
    }
    setBusyId(job.id);
    setError(null);
    try {
      const updated = await markApplied(job.id);
      setItems((prev) =>
        prev.map((row) => (row.id === job.id ? updated : row))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark applied');
    } finally {
      setBusyId(null);
    }
  }

  async function handleUnmark(job: JobDto) {
    setBusyId(job.id);
    setError(null);
    try {
      const updated = await unmarkPending(job.id);
      setItems((prev) =>
        prev.map((row) => (row.id === job.id ? updated : row))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unmark');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(job: JobDto) {
    setBusyId(job.id);
    setError(null);
    try {
      await deleteJob(job.id);
      const remaining = items.filter((row) => row.id !== job.id);
      if (remaining.length === 0 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await load();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove job');
    } finally {
      setBusyId(null);
    }
  }

  function toggleStatusSort() {
    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    setPage(1);
  }

  return (
    <>
      <div className="page-heading-row">
        <p className="subtitle page-heading">Pending &amp; Submitted jobs</p>
        <button
          type="button"
          className={`icon-btn reload-btn${loading ? ' is-loading' : ''}`}
          onClick={() => void load()}
          disabled={loading}
          aria-label="Reload jobs"
          title="Reload"
        >
          <ReloadIcon />
        </button>
      </div>

      <div className="toolbar">
        <div className="toolbar-group">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Prev
          </button>
          <span className="page-meta">
            Page {page} / {totalPages} · {total} jobs
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      </div>

      {error ? <div className="error">{error}</div> : null}

      <JobsTable
        items={items}
        loading={loading}
        busyId={busyId}
        sortDir={sortDir}
        onToggleStatusSort={toggleStatusSort}
        onApply={(job) => void handleApply(job)}
        onUnmark={(job) => void handleUnmark(job)}
        onRemove={(job) => void handleRemove(job)}
      />
    </>
  );
}
