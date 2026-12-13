import { RunHistoryList } from '../../../components/runHistory/RunHistoryList';
import type { RunHistoryListItem } from '../../../components/runHistory/types';
import type { JsonImportUploadSummary } from '../infrastructure/importUploadsApi';
import {
  formatImportRunWhen,
  importRunStatusLabel,
} from '../hooks/formatImportRun';

type ImportRunListProps = {
  runs: JsonImportUploadSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

function toListItem(run: JsonImportUploadSummary): RunHistoryListItem {
  return {
    id: run.id,
    status: run.status,
    statusLabel: importRunStatusLabel(run.status),
    startedAtLabel: formatImportRunWhen(run.startedAt),
    label: run.label,
    metricsLabel: `read ${run.counters.read} · repaired ${run.counters.repaired} · invalid ${run.counters.invalid}`,
  };
}

/** Sidebar of past JSON import runs. */
export function ImportRunList({
  runs,
  selectedId,
  onSelect,
}: ImportRunListProps) {
  return (
    <RunHistoryList
      items={runs.map(toListItem)}
      selectedId={selectedId}
      onSelect={onSelect}
      emptyTitle="No imports yet"
      emptyHelp="Run a JSON job import to see upload traces here."
    />
  );
}
