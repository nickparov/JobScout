import {
  useEffect,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  loadDiscoverRunDetail,
  loadDiscoverRunList,
  type DiscoverRunSnapshot,
  type DiscoverRunSummary,
} from '../../../infrastructure/discoverRunsApi';
import { errorMessage } from '../errorMessage';
import type { DiscoverRunsLoadStatus } from '../types';

const POLL_MS = 1000;

type UseLoadSelectedDiscoverRunDetailArgs = {
  selectedId: string | null;
  selectedIdRef: MutableRefObject<string | null>;
  isLive: boolean;
  setRuns: Dispatch<SetStateAction<DiscoverRunSummary[]>>;
  setDetail: Dispatch<SetStateAction<DiscoverRunSnapshot | null>>;
  setLoadStatus: Dispatch<SetStateAction<DiscoverRunsLoadStatus>>;
};

// Load the selected run's detail; while live, poll list + detail.
export function useLoadSelectedDiscoverRunDetail({
  selectedId,
  selectedIdRef,
  isLive,
  setRuns,
  setDetail,
  setLoadStatus,
}: UseLoadSelectedDiscoverRunDetailArgs) {
  useEffect(() => {
    if (!selectedId) return;
    const requestedId = selectedId;
    let cancelled = false;
    void (async () => {
      setLoadStatus((current) =>
        current.status === 'error' ? { status: 'ready' } : current
      );
      try {
        const next = await loadDiscoverRunDetail(requestedId);
        if (cancelled || selectedIdRef.current !== requestedId) return;
        setDetail(next);
      } catch (err) {
        if (!cancelled && selectedIdRef.current === requestedId) {
          setLoadStatus({
            status: 'error',
            message: errorMessage(err, 'Failed to load discover run'),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, selectedIdRef, setDetail, setLoadStatus]);

  useEffect(() => {
    if (!selectedId || !isLive) return;
    const requestedId = selectedId;
    const timer = window.setInterval(() => {
      void loadDiscoverRunList()
        .then((next) => {
          if (selectedIdRef.current === requestedId) setRuns(next);
        })
        .catch(() => undefined);
      void loadDiscoverRunDetail(requestedId)
        .then((next) => {
          if (selectedIdRef.current !== requestedId) return;
          setDetail(next);
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [selectedId, selectedIdRef, isLive, setRuns, setDetail]);
}
