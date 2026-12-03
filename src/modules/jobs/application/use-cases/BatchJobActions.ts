import type { Job } from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import { JobNotFoundError } from '../../domain/errors/JobNotFoundError.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';

export type BatchJobAction = 'apply' | 'unmark' | 'remove';

export interface BatchJobActionsInput {
  ids: string[];
  action: BatchJobAction;
}

export type BatchJobActionsResult =
  | { action: 'apply' | 'unmark'; items: Job[] }
  | { action: 'remove'; deleted: number };

export class BatchJobActions {
  constructor(private readonly repository: IJobRepository) {}

  async execute(input: BatchJobActionsInput): Promise<BatchJobActionsResult> {
    const ids = [...new Set(input.ids)];

    for (const id of ids) {
      const existing = await this.repository.findById(id);
      if (!existing) throw new JobNotFoundError(id);
    }

    if (input.action === 'remove') {
      let deleted = 0;
      for (const id of ids) {
        const ok = await this.repository.deleteById(id);
        if (!ok) throw new JobNotFoundError(id);
        deleted += 1;
      }
      return { action: 'remove', deleted };
    }

    const status =
      input.action === 'apply' ? JobStatus.SUBMITTED : JobStatus.PENDING;
    const items: Job[] = [];
    for (const id of ids) {
      await this.repository.updateStatus(id, status);
      const updated = await this.repository.findById(id);
      if (!updated) throw new JobNotFoundError(id);
      items.push(updated);
    }
    return { action: input.action, items };
  }
}
