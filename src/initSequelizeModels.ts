import type { Sequelize } from 'sequelize';
import { initDiscoverRunModel } from './modules/discovery/infrastructure/persistence/DiscoverRunModel.js';
import { initJsonImportUploadEventModel } from './modules/jobs/infrastructure/persistence/JsonImportUploadEventModel.js';
import { initJsonImportUploadModel } from './modules/jobs/infrastructure/persistence/JsonImportUploadModel.js';
import { initJobModel } from './modules/jobs/infrastructure/persistence/JobModel.js';
import { initExternalSubmissionDayModel } from './modules/stats/infrastructure/persistence/ExternalSubmissionDayModel.js';

/** Composition-root helper: register all feature Sequelize models. */
export function initSequelizeModels(sequelize: Sequelize): void {
  initJobModel(sequelize);
  initExternalSubmissionDayModel(sequelize);
  initDiscoverRunModel(sequelize);
  initJsonImportUploadModel(sequelize);
  initJsonImportUploadEventModel(sequelize);
}
