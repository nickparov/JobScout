import type {
  JsonImportUploadEvent,
  JsonImportUploadSummary,
} from '../infrastructure/importUploadsApi';

export function formatImportRunWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function importRunStatusLabel(
  status: JsonImportUploadSummary['status']
): string {
  if (status === 'running') return 'Running';
  if (status === 'failed') return 'Failed';
  return 'Completed';
}

export function filterEvents(
  events: JsonImportUploadEvent[],
  filters: { step: string; level: string }
): JsonImportUploadEvent[] {
  return events.filter((event) => {
    if (filters.step !== 'all' && event.step !== filters.step) return false;
    if (filters.level !== 'all' && event.level !== filters.level) return false;
    return true;
  });
}

export function uniqueSteps(events: JsonImportUploadEvent[]): string[] {
  return [...new Set(events.map((event) => event.step))];
}
