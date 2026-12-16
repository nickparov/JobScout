import { RunHistoryList } from '../../../components/runHistory/RunHistoryList';
import type { RunHistoryListItem } from '../../../components/runHistory/types';
import type { DiscoverRunSummary } from '../../../infrastructure/DiscoverRepository';
import {
  discoverStatusLabel,
  formatDiscoverWhen,
} from '../hooks/formatDiscover';

type DiscoversListProps = {
  discovers: DiscoverRunSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

function toListItem(item: DiscoverRunSummary): RunHistoryListItem {
  return {
    id: item.id,
    status: item.status,
    statusLabel: discoverStatusLabel(item.status),
    startedAtLabel: formatDiscoverWhen(item.startedAt),
    label: 'Discover',
    metricsLabel: `inserted ${item.counters.inserted} · filtered ${item.counters.filteredOut} · dup ${item.counters.duplicates}`,
  };
}

/** Sidebar of past discovers. */
export function DiscoversList({
  discovers,
  selectedId,
  onSelect,
}: DiscoversListProps) {
  return (
    <RunHistoryList
      items={discovers.map(toListItem)}
      selectedId={selectedId}
      onSelect={onSelect}
      emptyTitle="No discovers yet"
      emptyHelp="Start discover above to watch live progress and inspect past discovers here."
    />
  );
}
