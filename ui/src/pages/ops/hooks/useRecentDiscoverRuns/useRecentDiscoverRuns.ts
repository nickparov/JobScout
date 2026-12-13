import { useCallback, useRef, useState } from 'react';
import {
  loadDiscoverRunDetail,
  loadDiscoverRunList,
  type DiscoverRunSnapshot,
  type DiscoverRunSummary,
} from '../../infrastructure/discoverRunsApi';
import { errorMessage } from './errorMessage';
import { useLoadRecentDiscoverRunList } from './hooks/useLoadRecentDiscoverRunList';
import { useLoadSelectedDiscoverRunDetail } from './hooks/useLoadSelectedDiscoverRunDetail';
import type { DiscoverRunsLoadStatus } from './types';

export type { DiscoverRunsLoadStatus } from './types';

// Recent discover runs: list, selection, and selected run detail/log polling.
export function useRecentDiscoverRuns() {
  const [runs, setRuns] = useState<DiscoverRunSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<DiscoverRunSnapshot | null>(null);
  const [loadStatus, setLoadStatus] = useState<DiscoverRunsLoadStatus>({
    status: 'loading',
  });
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const visibleDetail = detail?.id === selectedId ? detail : null;
  const isLive =
    visibleDetail?.status === 'running' ||
    visibleDetail?.status === 'cancelling';

  useLoadRecentDiscoverRunList({ setRuns, setSelectedId, setLoadStatus });
  useLoadSelectedDiscoverRunDetail({
    selectedId,
    selectedIdRef,
    isLive,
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
      const nextRuns = await loadDiscoverRunList();
      setRuns(nextRuns);
      const id = selectedIdRef.current;
      if (id) {
        const nextDetail = await loadDiscoverRunDetail(id);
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
