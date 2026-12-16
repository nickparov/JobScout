import type { DiscoverRunStatus } from '../../../infrastructure/DiscoverRepository';
import { formatRunWhen } from '../../../components/runHistory/formatRunWhen';

export { formatRunWhen as formatDiscoverWhen };

export function discoverStatusLabel(status: DiscoverRunStatus): string {
  if (status === 'running') return 'Running';
  if (status === 'cancelling') return 'Stopping';
  if (status === 'failed') return 'Failed';
  return 'Completed';
}

export function humanizeResultStatus(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
