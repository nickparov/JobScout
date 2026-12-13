import { RunHistoryList } from '../../../components/runHistory/RunHistoryList';
import type { RunHistoryListItem } from '../../../components/runHistory/types';
import type { DiscoverRunSummary } from '../infrastructure/discoverRunsApi';
import {
  discoverRunStatusLabel,
  formatDiscoverRunWhen,
} from '../hooks/formatDiscoverRun';

type DiscoverRunListProps = {
  runs: DiscoverRunSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

function toListItem(run: DiscoverRunSummary): RunHistoryListItem {
  return {
    id: run.id,
    status: run.status,
    statusLabel: discoverRunStatusLabel(run.status),
    startedAtLabel: formatDiscoverRunWhen(run.startedAt),
    label: 'Discover',
    metricsLabel: `inserted ${run.counters.inserted} · filtered ${run.counters.filteredOut} · dup ${run.counters.duplicates}`,
  };
}

/** Sidebar of past discover runs. */
export function DiscoverRunList({
  runs,
  selectedId,
  onSelect,
}: DiscoverRunListProps) {
  return (
    <RunHistoryList
      items={runs.map(toListItem)}
      selectedId={selectedId}
      onSelect={onSelect}
      emptyTitle="No discover runs yet"
      emptyHelp="Start discover above to watch live progress and inspect past runs here."
    />
  );
}
