import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { RunHistoryLayout } from '../../../components/runHistory/RunHistoryLayout';
import { discoverRepository } from '../../../infrastructure/DiscoverRepository';
import { DiscoverDetails } from './DiscoverDetails';
import { DiscoverInsertedJobs } from './DiscoverInsertedJobs';
import { DiscoversList } from './DiscoversList';

type RecentDiscoversProps = {
  targetLimit?: number;
};

/** Recent discovers: pick one in the list and inspect its activity log. */
export function RecentDiscovers({ targetLimit }: RecentDiscoversProps) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const knownHeadIdRef = useRef<string | null | undefined>(undefined);

  const listQuery = useQuery({
    queryKey: ['discovers'],
    queryFn: () => discoverRepository.listDiscovers(),
    refetchInterval: 1500,
  });

  const discovers = listQuery.data ?? [];

  useEffect(() => {
    const nextHeadId = discovers[0]?.id ?? null;
    if (knownHeadIdRef.current === undefined) {
      setSelectedId((current) => current ?? nextHeadId);
    } else if (nextHeadId && nextHeadId !== knownHeadIdRef.current) {
      setSelectedId(nextHeadId);
    }
    knownHeadIdRef.current = nextHeadId;
  }, [discovers]);

  const detailQuery = useQuery({
    queryKey: ['discovers', selectedId],
    queryFn: () => discoverRepository.getDiscover(selectedId!),
    enabled: Boolean(selectedId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'running' || status === 'cancelling' ? 1000 : false;
    },
  });

  const visibleDetail =
    detailQuery.data?.id === selectedId ? detailQuery.data : null;
  const isLoading = listQuery.isLoading || listQuery.isFetching;

  const selectedStatus =
    visibleDetail?.status ??
    discovers.find((item) => item.id === selectedId)?.status;
  const insertedJobsLive =
    selectedStatus === 'running' || selectedStatus === 'cancelling';

  return (
    <section className="run-history">
      <header className="run-history-header">
        <div>
          <h3 className="run-history-title">Recent discovers</h3>
          <p className="run-history-help">
            Live and past board pulls with activity timelines. Select a discover
            to inspect log lines.
          </p>
        </div>
        <button
          type="button"
          className="ghost"
          disabled={isLoading}
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ['discovers'] });
          }}
        >
          Refresh
        </button>
      </header>

      <RunHistoryLayout
        sidebar={
          <DiscoversList
            discovers={discovers}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
        }
        main={
          visibleDetail ? (
            <DiscoverDetails
              key={selectedId}
              detail={visibleDetail}
              targetLimit={targetLimit}
            />
          ) : selectedId ? (
            <p className="muted">Loading…</p>
          ) : isLoading ? (
            <p className="muted">Loading…</p>
          ) : (
            <p className="muted">Select a discover to inspect its timeline.</p>
          )
        }
      />

      {selectedId ? (
        <DiscoverInsertedJobs
          discoverId={selectedId}
          isLive={Boolean(insertedJobsLive)}
        />
      ) : null}
    </section>
  );
}
