import type { WorkplaceType } from '../../../../platform/job-kernel/domain/entities/Job.js';

/** Best-effort workplace normalization from free-text location / flags. */
export function inferWorkplaceType(input: {
  locationText?: string | undefined;
  isRemote?: boolean | undefined;
  workplaceHint?: string | undefined;
}): WorkplaceType | undefined {
  const hint = (input.workplaceHint ?? '').toLowerCase();
  if (hint.includes('hybrid')) return 'HYBRID';
  if (hint.includes('onsite') || hint.includes('on-site') || hint.includes('office')) {
    return 'ONSITE';
  }
  if (hint.includes('remote')) return 'REMOTE';

  if (input.isRemote === true) return 'REMOTE';

  const loc = (input.locationText ?? '').toLowerCase();
  if (!loc) return undefined;
  if (loc.includes('hybrid')) return 'HYBRID';
  if (loc.includes('remote') || loc.includes('anywhere') || loc.includes('distributed')) {
    return 'REMOTE';
  }
  return 'ONSITE';
}
