import type { Sequelize } from 'sequelize';
import { initDiscoverRunModel } from './modules/discovery/infrastructure/persistence/DiscoverRunModel.js';
import { initJobModel } from './modules/jobs/infrastructure/persistence/JobModel.js';
import { initExternalSubmissionDayModel } from './modules/stats/infrastructure/persistence/ExternalSubmissionDayModel.js';

/** Composition-root helper: register all feature Sequelize models. */
export function initSequelizeModels(sequelize: Sequelize): void {
  initJobModel(sequelize);
  initExternalSubmissionDayModel(sequelize);
  initDiscoverRunModel(sequelize);
}
