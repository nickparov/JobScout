import { JobNotFoundError } from '../../domain/errors/JobNotFoundError.js';
import type { IJobRepository } from '../../../../platform/job-kernel/application/ports/IJobRepository.js';

export class DeleteJob {
  constructor(private readonly repository: IJobRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.repository.findById(id);
    if (!existing) throw new JobNotFoundError(id);

    const deleted = await this.repository.deleteById(id);
    if (!deleted) throw new JobNotFoundError(id);
  }
}
