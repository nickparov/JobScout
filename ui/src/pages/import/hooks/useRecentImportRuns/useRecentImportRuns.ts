import { useCallback, useRef, useState } from 'react';
import {
  loadImportUploadDetail,
  loadImportUploadList,
  type JsonImportUploadDetail,
  type JsonImportUploadSummary,
} from '../../infrastructure/importUploadsApi';
import { errorMessage } from './errorMessage';
import { useLoadRecentImportRunList } from './hooks/useLoadRecentImportRunList';
import { useLoadSelectedImportRunDetail } from './hooks/useLoadSelectedImportRunDetail';
import type { ImportRunsLoadStatus } from './types';

export type { ImportRunsLoadStatus } from './types';

// Recent import runs: list, which run is selected, and that run's server detail.
// Timeline filters stay on ImportRunDetails; this hook only loads and polls.
export function useRecentImportRuns() {
  const [runs, setRuns] = useState<JsonImportUploadSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<JsonImportUploadDetail | null>(null);
  const [loadStatus, setLoadStatus] = useState<ImportRunsLoadStatus>({
    status: 'loading',
  });
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const visibleDetail = detail?.id === selectedId ? detail : null;

  useLoadRecentImportRunList({ setRuns, setSelectedId, setLoadStatus });
  useLoadSelectedImportRunDetail({
    selectedId,
    selectedIdRef,
    isRunning: visibleDetail?.status === 'running',
    setRuns,
    setDetail,
    setLoadStatus,
  });

  const selectRun = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const refresh = useCallback(async () => {
    setLoadStatus({ status: 'loading' });
    try {
      const nextRuns = await loadImportUploadList();
      setRuns(nextRuns);
      const id = selectedIdRef.current;
      if (id) {
        const nextDetail = await loadImportUploadDetail(id);
        if (selectedIdRef.current === id) setDetail(nextDetail);
      }
      setLoadStatus((current) =>
        current.status === 'loading' ? { status: 'ready' } : current
      );
    } catch (err) {
      setLoadStatus({
        status: 'error',
        message: errorMessage(err, 'Failed to refresh'),
      });
    }
  }, []);

  return {
    runs,
    selectedId,
    visibleDetail,
    loadStatus,
    selectRun,
    refresh,
  };
}
