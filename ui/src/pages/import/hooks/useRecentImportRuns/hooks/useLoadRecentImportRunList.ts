import { useEffect, type Dispatch, type SetStateAction } from 'react';
import {
  loadImportUploadList,
  type JsonImportUploadSummary,
} from '../../../infrastructure/importUploadsApi';
import { errorMessage } from '../errorMessage';
import type { ImportRunsLoadStatus } from '../types';

const POLL_MS = 1500;

type UseLoadRecentImportRunListArgs = {
  setRuns: Dispatch<SetStateAction<JsonImportUploadSummary[]>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setLoadStatus: Dispatch<SetStateAction<ImportRunsLoadStatus>>;
};

// Load the sidebar list, keep polling, and focus the newest run when one appears.
export function useLoadRecentImportRunList({
  setRuns,
  setSelectedId,
  setLoadStatus,
}: UseLoadRecentImportRunListArgs) {
  useEffect(() => {
    let cancelled = false;
    // undefined = first response not applied yet; then track the list head id.
    let knownHeadId: string | null | undefined;

    async function refreshList(showLoading: boolean) {
      if (showLoading) setLoadStatus({ status: 'loading' });
      try {
        const next = await loadImportUploadList();
        if (cancelled) return;
        setRuns(next);

        const nextHeadId = next[0]?.id ?? null;
        if (knownHeadId === undefined) {
          // First paint: default to newest if nothing is selected yet.
          setSelectedId((current) => current ?? nextHeadId);
        } else if (nextHeadId && nextHeadId !== knownHeadId) {
          // A newer run showed up at the top (e.g. after a job import).
          setSelectedId(nextHeadId);
        }
        knownHeadId = nextHeadId;

        if (showLoading) {
          setLoadStatus((current) =>
            current.status === 'loading' ? { status: 'ready' } : current
          );
        }
      } catch (err) {
        if (!cancelled && showLoading) {
          setLoadStatus({
            status: 'error',
            message: errorMessage(err, 'Failed to load uploads'),
          });
        }
      }
    }

    void refreshList(true);
    const timer = window.setInterval(() => {
      void refreshList(false);
    }, POLL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [setRuns, setSelectedId, setLoadStatus]);
}
