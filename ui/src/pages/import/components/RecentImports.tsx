import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { importRepository } from '../../../infrastructure/ImportRepository';
import { RunHistoryLayout } from '../../../components/runHistory/RunHistoryLayout';
import { ImportDetails } from './ImportDetails';
import { ImportsList } from './ImportsList';

/** Recent JSON imports: pick one in the list and inspect its timeline. */
export function RecentImports() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const knownHeadIdRef = useRef<string | null | undefined>(undefined);

  const listQuery = useQuery({
    queryKey: ['imports'],
    queryFn: () => importRepository.listImports(),
    refetchInterval: 1500,
  });

  const imports = listQuery.data ?? [];

  // Default to newest; jump to a new head when a fresh import appears.
  useEffect(() => {
    const nextHeadId = imports[0]?.id ?? null;
    if (knownHeadIdRef.current === undefined) {
      setSelectedId((current) => current ?? nextHeadId);
    } else if (nextHeadId && nextHeadId !== knownHeadIdRef.current) {
      setSelectedId(nextHeadId);
    }
    knownHeadIdRef.current = nextHeadId;
  }, [imports]);

  const detailQuery = useQuery({
    queryKey: ['imports', selectedId],
    queryFn: () => importRepository.getImport(selectedId!),
    enabled: Boolean(selectedId),
    refetchInterval: (query) =>
      query.state.data?.status === 'running' ? 1500 : false,
  });

  const visibleDetail =
    detailQuery.data?.id === selectedId ? detailQuery.data : null;
  const isLoading = listQuery.isLoading || listQuery.isFetching;

  return (
    <section className="run-history">
      <header className="run-history-header">
        <div>
          <h3 className="run-history-title">Recent imports</h3>
          <p className="run-history-help">
            Job-record uploads with parse/repair timelines. Select an import to
            inspect events.
          </p>
        </div>
        <button
          type="button"
          className="ghost"
          disabled={isLoading}
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ['imports'] });
          }}
        >
          Refresh
        </button>
      </header>

      <RunHistoryLayout
        sidebar={
          <ImportsList
            imports={imports}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
        }
        main={
          visibleDetail ? (
            <ImportDetails key={selectedId} detail={visibleDetail} />
          ) : selectedId ? (
            <p className="muted">Loading…</p>
          ) : isLoading ? (
            <p className="muted">Loading…</p>
          ) : (
            <p className="muted">Select an upload to inspect its timeline.</p>
          )
        }
      />
    </section>
  );
}
