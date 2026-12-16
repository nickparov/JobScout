import type { Job } from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import { JobNotFoundError } from '../../domain/errors/JobNotFoundError.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';

/** Supported bulk mutations the jobs UI can fire in one request. */
export type BatchJobAction = 'apply' | 'unmark' | 'remove';

/** Caller-supplied job ids plus which bulk mutation to run. */
export interface BatchJobActionsInput {
  ids: string[];
  action: BatchJobAction;
}

/**
 * Status updates return the refreshed jobs; remove returns only a delete count.
 * Keeps the response shape aligned with what each action actually changes.
 */
export type BatchJobActionsResult =
  | { action: 'apply' | 'unmark'; items: Job[] }
  | { action: 'remove'; deleted: number };

/**
 * Applies one status or delete action across many jobs in a single use case.
 * Fail-fast on missing ids so the batch never partially succeeds.
 */
export class BatchJobActions {
  constructor(private readonly repository: IJobRepository) {}

  async execute(input: BatchJobActionsInput): Promise<BatchJobActionsResult> {
    // Drop duplicate ids so we never update or delete the same job twice.
    const ids = [...new Set(input.ids)];

    // Preflight: every id must exist before any mutation starts.
    const existing = await this.repository.findByIds(ids);
    if (existing.length !== ids.length) {
      const foundIds = new Set(existing.map((job) => job.id));
      const missingId = ids.find((id) => !foundIds.has(id));
      throw new JobNotFoundError(missingId ?? ids[0]!);
    }

    // Remove path: hard-delete each job and report how many were deleted.
    if (input.action === 'remove') {
      let deleted = 0;
      for (const id of ids) {
        const ok = await this.repository.deleteById(id);
        if (!ok) throw new JobNotFoundError(id);
        deleted += 1;
      }
      return { action: 'remove', deleted };
    }

    // Apply / unmark: one bulk patch, then return the refreshed rows.
    const status =
      input.action === 'apply' ? JobStatus.SUBMITTED : JobStatus.PENDING;
    const items = await this.repository.updateByIds(ids, { status });
    return { action: input.action, items };
  }
}
