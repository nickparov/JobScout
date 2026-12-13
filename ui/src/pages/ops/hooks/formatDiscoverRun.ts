import type { DiscoverRunStatus } from '../../../api';
import { formatRunWhen } from '../../../components/runHistory/formatRunWhen';

export { formatRunWhen as formatDiscoverRunWhen };

export function discoverRunStatusLabel(status: DiscoverRunStatus): string {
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
