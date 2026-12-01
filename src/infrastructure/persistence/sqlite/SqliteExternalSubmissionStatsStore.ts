import type Database from 'better-sqlite3';
import type {
  ExternalDayCount,
  IExternalSubmissionStatsStore,
} from '../../../application/ports/IExternalSubmissionStatsStore.js';

export class SqliteExternalSubmissionStatsStore
  implements IExternalSubmissionStatsStore
{
  constructor(private readonly db: Database.Database) {}

  async addToDay(day: string, amount: number): Promise<ExternalDayCount> {
    if (!Number.isInteger(amount) || amount < 1) {
      throw new Error('amount must be a positive integer');
    }
    this.db
      .prepare(
        `INSERT INTO external_submission_days (day, count) VALUES (?, ?)
         ON CONFLICT(day) DO UPDATE SET count = count + excluded.count`
      )
      .run(day, amount);

    const row = this.db
      .prepare('SELECT day, count FROM external_submission_days WHERE day = ?')
      .get(day) as { day: string; count: number };

    return { day: row.day, count: row.count };
  }

  async getCountsBetween(
    fromDay: string,
    toDay: string
  ): Promise<ExternalDayCount[]> {
    const rows = this.db
      .prepare(
        `SELECT day, count FROM external_submission_days
         WHERE day >= ? AND day <= ?
         ORDER BY day ASC`
      )
      .all(fromDay, toDay) as Array<{ day: string; count: number }>;

    return rows.map((row) => ({ day: row.day, count: row.count }));
  }
}
