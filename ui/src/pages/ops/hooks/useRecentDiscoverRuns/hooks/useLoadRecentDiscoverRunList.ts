import { useEffect, type Dispatch, type SetStateAction } from 'react';
import {
  loadDiscoverRunList,
  type DiscoverRunSummary,
} from '../../../infrastructure/discoverRunsApi';
import { errorMessage } from '../errorMessage';
import type { DiscoverRunsLoadStatus } from '../types';

const POLL_MS = 1500;

type UseLoadRecentDiscoverRunListArgs = {
  setRuns: Dispatch<SetStateAction<DiscoverRunSummary[]>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setLoadStatus: Dispatch<SetStateAction<DiscoverRunsLoadStatus>>;
};

// Load the sidebar list, keep polling, and focus the newest run when one appears.
export function useLoadRecentDiscoverRunList({
  setRuns,
  setSelectedId,
  setLoadStatus,
}: UseLoadRecentDiscoverRunListArgs) {
  useEffect(() => {
    let cancelled = false;
    let knownHeadId: string | null | undefined;

    async function refreshList(showLoading: boolean) {
      if (showLoading) setLoadStatus({ status: 'loading' });
      try {
        const next = await loadDiscoverRunList();
        if (cancelled) return;
        setRuns(next);

        const nextHeadId = next[0]?.id ?? null;
        if (knownHeadId === undefined) {
          setSelectedId((current) => current ?? nextHeadId);
        } else if (nextHeadId && nextHeadId !== knownHeadId) {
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
            message: errorMessage(err, 'Failed to load discover runs'),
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
