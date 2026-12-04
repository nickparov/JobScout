import { useCallback, useEffect, useRef, useState } from 'react';
import {
  batchJobs,
  deleteJob,
  fetchJobsPage,
  markApplied,
  unmarkPending,
  type BatchJobAction,
  type JobDto,
  type SortDir,
} from '../../api';
import { JobsTable } from './components/JobsTable';

const POLL_MS = 2000;

export function JobsPage() {
  const [items, setItems] = useState<JobDto[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [busyBatch, setBusyBatch] = useState(false);

  const busyIdRef = useRef(busyId);
  const busyBatchRef = useRef(busyBatch);
  busyIdRef.current = busyId;
  busyBatchRef.current = busyBatch;

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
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
      setSelectedIds((prev) => {
        if (prev.size === 0) return prev;
        const visible = new Set(result.items.map((job) => job.id));
        const next = new Set([...prev].filter((id) => visible.has(id)));
        return next.size === prev.size ? prev : next;
      });
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Failed to load jobs');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, sortDir]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      if (busyIdRef.current || busyBatchRef.current) return;
      void load({ silent: true });
    };
    const timer = window.setInterval(tick, POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    clearSelection();
  }, [page, sortDir, clearSelection]);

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

  function toggleSelectionMode() {
    setSelectionMode((on) => {
      if (on) clearSelection();
      return !on;
    });
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const allSelected =
        items.length > 0 && items.every((job) => prev.has(job.id));
      if (allSelected) return new Set();
      return new Set(items.map((job) => job.id));
    });
  }

  async function handleBatch(action: BatchJobAction) {
    const ids = [...selectedIds];
    if (ids.length === 0) return;

    setBusyBatch(true);
    setError(null);
    try {
      const result = await batchJobs(ids, action);
      clearSelection();

      if (action === 'remove') {
        const remaining = items.filter((row) => !ids.includes(row.id));
        if (remaining.length === 0 && page > 1) {
          setPage((p) => p - 1);
        } else {
          await load();
        }
        return;
      }

      if ('items' in result) {
        const byId = new Map(result.items.map((job) => [job.id, job]));
        setItems((prev) =>
          prev.map((row) => byId.get(row.id) ?? row)
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Failed to ${action} selected jobs`
      );
    } finally {
      setBusyBatch(false);
    }
  }

  function toggleStatusSort() {
    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    setPage(1);
  }

  const selectedCount = selectedIds.size;

  return (
    <>
      <div className="page-heading-row">
        <p className="subtitle page-heading">Pending &amp; Submitted jobs</p>
      </div>

      <div className="toolbar">
        <div className="toolbar-group">
          <button
            type="button"
            className={selectionMode ? 'primary' : undefined}
            onClick={toggleSelectionMode}
            disabled={busyBatch}
            aria-pressed={selectionMode}
          >
            {selectionMode ? 'Done' : 'Select'}
          </button>
          {selectionMode && selectedCount > 0 ? (
            <>
              <span className="page-meta">{selectedCount} selected</span>
              <button
                type="button"
                disabled={busyBatch}
                onClick={() => void handleBatch('apply')}
              >
                Mark applied
              </button>
              <button
                type="button"
                disabled={busyBatch}
                onClick={() => void handleBatch('unmark')}
              >
                Unmark
              </button>
              <button
                type="button"
                className="danger"
                disabled={busyBatch}
                onClick={() => void handleBatch('remove')}
              >
                Remove
              </button>
            </>
          ) : null}
        </div>
        <div className="toolbar-group">
          <button
            type="button"
            disabled={page <= 1 || loading || busyBatch}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Prev
          </button>
          <span className="page-meta">
            Page {page} / {totalPages} · {total} jobs
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading || busyBatch}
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
        selectionMode={selectionMode}
        selectedIds={selectedIds}
        busyBatch={busyBatch}
        onToggleStatusSort={toggleStatusSort}
        onToggleSelectAll={toggleSelectAll}
        onToggleSelect={toggleSelect}
        onApply={(job) => void handleApply(job)}
        onUnmark={(job) => void handleUnmark(job)}
        onRemove={(job) => void handleRemove(job)}
      />
    </>
  );
}
