import {
  useEffect,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  loadImportUploadDetail,
  loadImportUploadList,
  type JsonImportUploadDetail,
  type JsonImportUploadSummary,
} from '../../../infrastructure/importUploadsApi';
import { errorMessage } from '../errorMessage';
import type { ImportRunsLoadStatus } from '../types';

const POLL_MS = 1500;

type UseLoadSelectedImportRunDetailArgs = {
  selectedId: string | null;
  selectedIdRef: MutableRefObject<string | null>;
  isRunning: boolean;
  setRuns: Dispatch<SetStateAction<JsonImportUploadSummary[]>>;
  setDetail: Dispatch<SetStateAction<JsonImportUploadDetail | null>>;
  setLoadStatus: Dispatch<SetStateAction<ImportRunsLoadStatus>>;
};

// Load the selected run's detail; while it is still running, poll list + detail.
export function useLoadSelectedImportRunDetail({
  selectedId,
  selectedIdRef,
  isRunning,
  setRuns,
  setDetail,
  setLoadStatus,
}: UseLoadSelectedImportRunDetailArgs) {
  useEffect(() => {
    if (!selectedId) return;
    const requestedId = selectedId;
    let cancelled = false;
    void (async () => {
      setLoadStatus((current) =>
        current.status === 'error' ? { status: 'ready' } : current
      );
      try {
        const next = await loadImportUploadDetail(requestedId);
        if (cancelled || selectedIdRef.current !== requestedId) return;
        setDetail(next);
      } catch (err) {
        if (!cancelled && selectedIdRef.current === requestedId) {
          setLoadStatus({
            status: 'error',
            message: errorMessage(err, 'Failed to load upload'),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, selectedIdRef, setDetail, setLoadStatus]);

  // Silent refresh while the selected run is in progress; stop once it leaves running.
  useEffect(() => {
    if (!selectedId || !isRunning) return;
    const requestedId = selectedId;
    const timer = window.setInterval(() => {
      void loadImportUploadList()
        .then((next) => {
          if (selectedIdRef.current === requestedId) setRuns(next);
        })
        .catch(() => undefined);
      void loadImportUploadDetail(requestedId)
        .then((next) => {
          if (selectedIdRef.current !== requestedId) return;
          setDetail(next);
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [selectedId, selectedIdRef, isRunning, setRuns, setDetail]);
}
