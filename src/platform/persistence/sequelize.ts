import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QueryTypes, Sequelize } from 'sequelize';

const here = dirname(fileURLToPath(import.meta.url));

export type InitSequelizeModels = (sequelize: Sequelize) => void;

export interface OpenSequelizeOptions {
  /** Feature modules register their models here — platform must not import modules. */
  initModels?: InitSequelizeModels;
}

export async function openSequelize(
  sqlitePath: string,
  options: OpenSequelizeOptions = {}
): Promise<Sequelize> {
  mkdirSync(dirname(sqlitePath), { recursive: true });

  const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: sqlitePath,
    logging: false,
  });

  await sequelize.authenticate();
  await sequelize.query('PRAGMA journal_mode = WAL;');
  await sequelize.query('PRAGMA busy_timeout = 5000;');
  await sequelize.query('PRAGMA foreign_keys = ON;');
  await migrate(sequelize);

  options.initModels?.(sequelize);

  return sequelize;
}

async function migrate(sequelize: Sequelize): Promise<void> {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await sequelize.query<{ id: string }>(
    'SELECT id FROM schema_migrations',
    { type: QueryTypes.SELECT }
  );
  const applied = new Set(appliedRows.map((row) => row.id));

  const migrations = [
    { id: '001_init', file: '001_init.sql' },
    { id: '002_discovery_fields', file: '002_discovery_fields.sql' },
    { id: '003_application_attempts', file: '003_application_attempts.sql' },
    { id: '004_drop_application_attempts', file: '004_drop_application_attempts.sql' },
    { id: '005_discover_runs', file: '005_discover_runs.sql' },
    { id: '006_external_submission_days', file: '006_external_submission_days.sql' },
    { id: '007_json_import_uploads', file: '007_json_import_uploads.sql' },
    { id: '008_discover_run_jobs', file: '008_discover_run_jobs.sql' },
  ];

  for (const migration of migrations) {
    if (applied.has(migration.id)) continue;
    const sql = readFileSync(join(here, 'migrations', migration.file), 'utf8');
    // sqlite3/sequelize execute one statement per query(); split files that
    // contain multiple statements (better-sqlite3 exec ran the whole file).
    const statements = sql
      .split(';')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    await sequelize.transaction(async (transaction) => {
      for (const statement of statements) {
        await sequelize.query(statement, { transaction });
      }
      await sequelize.query(
        'INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)',
        {
          replacements: [migration.id, new Date().toISOString()],
          transaction,
        }
      );
    });
  }
}
