import type { Job } from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import { JobNotFoundError } from '../../domain/errors/JobNotFoundError.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';

export class UnmarkJobPending {
  constructor(private readonly repository: IJobRepository) {}

  async execute(id: string): Promise<Job> {
    const existing = await this.repository.findById(id);
    if (!existing) throw new JobNotFoundError(id);

    await this.repository.updateStatus(id, JobStatus.PENDING);
    const updated = await this.repository.findById(id);
    if (!updated) throw new JobNotFoundError(id);
    return updated;
  }
}
