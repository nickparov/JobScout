import Database from 'better-sqlite3';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export function openDatabase(sqlitePath: string): Database.Database {
  mkdirSync(dirname(sqlitePath), { recursive: true });
  const db = new Database(sqlitePath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

function migrate(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    db
      .prepare('SELECT id FROM schema_migrations')
      .all()
      .map((row) => (row as { id: string }).id)
  );

  const migrations = [
    { id: '001_init', file: '001_init.sql' },
    { id: '002_discovery_fields', file: '002_discovery_fields.sql' },
    { id: '003_application_attempts', file: '003_application_attempts.sql' },
    { id: '004_drop_application_attempts', file: '004_drop_application_attempts.sql' },
    { id: '005_discover_runs', file: '005_discover_runs.sql' },
    { id: '006_external_submission_days', file: '006_external_submission_days.sql' },
  ];

  for (const migration of migrations) {
    if (applied.has(migration.id)) continue;
    const sql = readFileSync(join(here, 'migrations', migration.file), 'utf8');
    const run = db.transaction(() => {
      db.exec(sql);
      db.prepare(
        'INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)'
      ).run(migration.id, new Date().toISOString());
    });
    run();
  }
}
