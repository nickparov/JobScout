import { useCallback, useEffect, useState } from 'react';
import { UploadDetail } from './UploadDetail';
import { UploadList } from './UploadList';
import {
  loadImportUploadDetail,
  loadImportUploadList,
  type JsonImportUploadDetail,
  type JsonImportUploadSummary,
} from '../infrastructure/importUploadsApi';

const POLL_MS = 1500;

type ImportHistoryPanelProps = {
  /** When set (e.g. after a job import), select and load that upload. */
  focusUploadId?: string | null;
};

export function ImportHistoryPanel({ focusUploadId }: ImportHistoryPanelProps) {
  const [items, setItems] = useState<JsonImportUploadSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<JsonImportUploadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stepFilter, setStepFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');

  const refreshList = useCallback(async () => {
    const next = await loadImportUploadList();
    setItems(next);
    return next;
  }, []);

  const refreshDetail = useCallback(async (id: string) => {
    const next = await loadImportUploadDetail(id);
    setDetail(next);
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const next = await refreshList();
        if (cancelled) return;
        setSelectedId((current) => current ?? next[0]?.id ?? null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load uploads');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshList]);

  useEffect(() => {
    if (!focusUploadId) return;
    setStepFilter('all');
    setLevelFilter('all');
    setSelectedId(focusUploadId);
    void (async () => {
      setError(null);
      try {
        await refreshList();
        await refreshDetail(focusUploadId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load upload');
      }
    })();
  }, [focusUploadId, refreshDetail, refreshList]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      setError(null);
      try {
        await refreshDetail(selectedId);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load upload');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, refreshDetail]);

  useEffect(() => {
    if (!detail || detail.status !== 'running') return;
    const timer = window.setInterval(() => {
      void refreshList().catch(() => undefined);
      void refreshDetail(detail.id).catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [detail, refreshDetail, refreshList]);

  return (
    <section className="import-history">
      <header className="import-history-header">
        <div>
          <h3 className="import-history-title">Recent imports</h3>
          <p className="import-history-help">
            Job-record uploads with parse/repair timelines. Select a run to
            inspect events.
          </p>
        </div>
        <button
          type="button"
          className="ghost"
          disabled={loading}
          onClick={() => {
            void (async () => {
              setLoading(true);
              setError(null);
              try {
                await refreshList();
                if (selectedId) await refreshDetail(selectedId);
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : 'Failed to refresh'
                );
              } finally {
                setLoading(false);
              }
            })();
          }}
        >
          Refresh
        </button>
      </header>

      {error ? <div className="error">{error}</div> : null}

      <div className="import-debug-layout">
        <aside className="import-debug-sidebar">
          <UploadList
            items={items}
            selectedId={selectedId}
            onSelect={(id) => {
              setStepFilter('all');
              setLevelFilter('all');
              setSelectedId(id);
            }}
          />
        </aside>
        <section className="import-debug-main">
          {detail ? (
            <UploadDetail
              detail={detail}
              stepFilter={stepFilter}
              levelFilter={levelFilter}
              onStepFilterChange={setStepFilter}
              onLevelFilterChange={setLevelFilter}
            />
          ) : loading ? (
            <p className="muted">Loading…</p>
          ) : (
            <p className="muted">Select an upload to inspect its timeline.</p>
          )}
        </section>
      </div>
    </section>
  );
}
