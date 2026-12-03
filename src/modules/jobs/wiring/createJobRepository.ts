import type { IJobRepository } from '../../../platform/job-kernel/application/ports/IJobRepository.js';
import { InMemoryJobRepository } from '../infrastructure/persistence/InMemoryJobRepository.js';
import { SequelizeJobRepository } from '../infrastructure/persistence/SequelizeJobRepository.js';
import { openSequelize } from '../../../platform/persistence/sequelize.js';

export async function createJobRepository(options: {
  jobRepo: 'sqlite' | 'memory' | string;
  sqlitePath: string;
}): Promise<IJobRepository> {
  if (options.jobRepo === 'sqlite') {
    await openSequelize(options.sqlitePath);
    return new SequelizeJobRepository();
  }
  return new InMemoryJobRepository();
}
