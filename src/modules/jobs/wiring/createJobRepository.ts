import type { IJobRepository } from '../../../platform/job-kernel/application/ports/IJobRepository.js';
import {
  openSequelize,
  type InitSequelizeModels,
} from '../../../platform/persistence/sequelize.js';
import { InMemoryJobRepository } from '../infrastructure/persistence/InMemoryJobRepository.js';
import { SequelizeJobRepository } from '../infrastructure/persistence/SequelizeJobRepository.js';

export async function createJobRepository(options: {
  jobRepo: 'sqlite' | 'memory' | string;
  sqlitePath: string;
  /** Required for sqlite — composition roots supply feature model registration. */
  initModels?: InitSequelizeModels;
}): Promise<IJobRepository> {
  if (options.jobRepo === 'sqlite') {
    await openSequelize(
      options.sqlitePath,
      options.initModels ? { initModels: options.initModels } : {}
    );
    return new SequelizeJobRepository();
  }
  return new InMemoryJobRepository();
}
