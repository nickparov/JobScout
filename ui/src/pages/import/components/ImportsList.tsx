import { RunHistoryList } from '../../../components/runHistory/RunHistoryList';
import type { RunHistoryListItem } from '../../../components/runHistory/types';
import type { JsonImportUploadSummary } from '../../../infrastructure/ImportRepository';
import { formatImportWhen, importStatusLabel } from '../hooks/formatImport';

type ImportsListProps = {
  imports: JsonImportUploadSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

function toListItem(item: JsonImportUploadSummary): RunHistoryListItem {
  return {
    id: item.id,
    status: item.status,
    statusLabel: importStatusLabel(item.status),
    startedAtLabel: formatImportWhen(item.startedAt),
    label: item.label,
    metricsLabel: `read ${item.counters.read} · repaired ${item.counters.repaired} · invalid ${item.counters.invalid}`,
  };
}

/** Sidebar of past JSON imports. */
export function ImportsList({
  imports,
  selectedId,
  onSelect,
}: ImportsListProps) {
  return (
    <RunHistoryList
      items={imports.map(toListItem)}
      selectedId={selectedId}
      onSelect={onSelect}
      emptyTitle="No imports yet"
      emptyHelp="Run a JSON job import to see upload traces here."
    />
  );
}
