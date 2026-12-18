import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { errorToastStore } from '../../components/errorToast/errorToastStore';
import {
  jobRepository,
  type BatchJobAction,
  type JobDto,
  type SortDir,
} from '../../infrastructure/JobRepository';
import { JobsTable } from './components/JobsTable';

const POLL_MS = 2000;
const SEARCH_DEBOUNCE_MS = 300;

export function JobsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [searchDraft, setSearchDraft] = useState('');
  const [q, setQ] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  // Debounce the search box into committed `q` (resets pagination).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchDraft.trim();
      setQ((current) => {
        if (current === next) return current;
        setPage(1);
        return next;
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  const jobsQuery = useQuery({
    queryKey: ['jobs', { page, sortDir, q }],
    queryFn: () =>
      jobRepository.listPage({
        page,
        sortBy: 'status',
        sortDir,
        ...(q ? { q } : {}),
      }),
    refetchInterval: () => {
      if (document.visibilityState !== 'visible') return false;
      if (busyId) return false;
      return POLL_MS;
    },
  });

  const items = jobsQuery.data?.items ?? [];
  const total = jobsQuery.data?.total ?? 0;
  const totalPages = jobsQuery.data?.totalPages ?? 1;

  useEffect(() => {
    const resultPage = jobsQuery.data?.page;
    if (resultPage !== undefined && resultPage !== page) {
      setPage(resultPage);
    }
  }, [jobsQuery.data?.page, page]);

  // Drop selections that left the current page after a refetch.
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const visible = new Set(items.map((job) => job.id));
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  useEffect(() => {
    clearSelection();
  }, [page, sortDir, q, clearSelection]);

  function invalidateJobs() {
    return queryClient.invalidateQueries({ queryKey: ['jobs'] });
  }

  const applyMutation = useMutation({
    mutationFn: (id: string) => jobRepository.markApplied(id),
    onMutate: (id) => setBusyId(id),
    onSuccess: () => invalidateJobs(),
    onSettled: () => setBusyId(null),
  });

  const unmarkMutation = useMutation({
    mutationFn: (id: string) => jobRepository.unmarkPending(id),
    onMutate: (id) => setBusyId(id),
    onSuccess: () => invalidateJobs(),
    onSettled: () => setBusyId(null),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => jobRepository.delete(id),
    onMutate: (id) => setBusyId(id),
    onSuccess: async (_data, id) => {
      const remaining = items.filter((row) => row.id !== id);
      if (remaining.length <= 1 && page > 1) {
        setPage((p) => p - 1);
      }
      await invalidateJobs();
    },
    onSettled: () => setBusyId(null),
  });

  const batchMutation = useMutation({
    mutationFn: ({
      ids,
      action,
    }: {
      ids: string[];
      action: BatchJobAction;
    }) => jobRepository.batch(ids, action),
    onSuccess: async (_result, variables) => {
      clearSelection();
      if (variables.action === 'remove') {
        const remaining = items.filter(
          (row) => !variables.ids.includes(row.id)
        );
        if (remaining.length === 0 && page > 1) {
          setPage((p) => p - 1);
        }
      }
      await invalidateJobs();
    },
  });

  const busyBatch = batchMutation.isPending;
  const loading = jobsQuery.isLoading;

  function handleApply(job: JobDto) {
    if (job.applicationUrl) {
      window.open(job.applicationUrl, '_blank', 'noopener,noreferrer');
    }
    applyMutation.mutate(job.id);
  }

  async function handleCopy(job: JobDto) {
    if (!job.applicationUrl) return;
    try {
      await navigator.clipboard.writeText(job.applicationUrl);
    } catch {
      errorToastStore.showError('Could not copy to clipboard');
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectJob(id: string) {
    setSelectedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const anySelected = items.some((job) => prev.has(job.id));
      if (anySelected) return new Set();
      return new Set(items.map((job) => job.id));
    });
  }

  function handleBatch(action: BatchJobAction) {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    batchMutation.mutate({ ids, action });
  }

  function toggleStatusSort() {
    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    setPage(1);
  }

  const selectedCount = selectedIds.size;
  const hasSelection = selectedCount > 0;

  return (
    <section className="jobs-page">
      <header className="jobs-page-header">
        <h2 className="import-title">Jobs</h2>
        <p className="import-help">
          Pending and submitted roles. Search the list, or check rows for bulk
          actions.
        </p>
      </header>

      <div className={`jobs-panel${hasSelection ? ' has-selection' : ''}`}>
        <div className="jobs-panel-toolbar">
          <div className="jobs-search">
            <label className="jobs-search-label" htmlFor="jobs-search">
              Search
            </label>
            <input
              id="jobs-search"
              className="jobs-search-input"
              type="search"
              placeholder="Search company, title, location…"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              autoComplete="off"
            />
          </div>

          <div className="jobs-pagination" aria-label="Pagination">
            <button
              type="button"
              className="ghost"
              disabled={page <= 1 || loading || busyBatch}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </button>
            <span className="page-meta">
              {page} / {totalPages}
              <span className="jobs-pagination-total"> · {total}</span>
            </span>
            <button
              type="button"
              className="ghost"
              disabled={page >= totalPages || loading || busyBatch}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>

        <div
          className={`jobs-selection-bar${hasSelection ? ' is-visible' : ''}`}
          aria-live="polite"
          aria-hidden={!hasSelection}
        >
          <span className="jobs-selection-count">
            {selectedCount} selected
          </span>
          <div className="jobs-selection-actions">
            <button
              type="button"
              disabled={busyBatch || !hasSelection}
              onClick={() => handleBatch('apply')}
            >
              Mark applied
            </button>
            <button
              type="button"
              disabled={busyBatch || !hasSelection}
              onClick={() => handleBatch('unmark')}
            >
              Unmark
            </button>
            <button
              type="button"
              className="danger"
              disabled={busyBatch || !hasSelection}
              onClick={() => handleBatch('remove')}
            >
              Remove
            </button>
            <button
              type="button"
              className="ghost"
              disabled={busyBatch || !hasSelection}
              onClick={clearSelection}
            >
              Clear
            </button>
          </div>
        </div>

        <JobsTable
          items={items}
          loading={loading}
          busyId={busyId}
          sortDir={sortDir}
          selectedIds={selectedIds}
          busyBatch={busyBatch}
          onToggleStatusSort={toggleStatusSort}
          onToggleSelectAll={toggleSelectAll}
          onToggleSelect={toggleSelect}
          onSelect={selectJob}
          onApply={handleApply}
          onCopy={(job) => void handleCopy(job)}
          onMark={(job) => applyMutation.mutate(job.id)}
          onUnmark={(job) => unmarkMutation.mutate(job.id)}
          onRemove={(job) => removeMutation.mutate(job.id)}
        />
      </div>
    </section>
  );
}
