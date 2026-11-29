import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Sequelize } from 'sequelize';
import { initJobModel } from './JobModel.js';

export async function openSequelize(sqlitePath: string): Promise<Sequelize> {
  mkdirSync(dirname(sqlitePath), { recursive: true });

  const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: sqlitePath,
    logging: false,
  });

  initJobModel(sequelize);
  await sequelize.authenticate();
  return sequelize;
}
