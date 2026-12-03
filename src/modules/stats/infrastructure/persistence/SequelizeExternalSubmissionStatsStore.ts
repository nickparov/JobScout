import { Op } from 'sequelize';
import type {
  ExternalDayCount,
  IExternalSubmissionStatsStore,
} from '../../application/ports/IExternalSubmissionStatsStore.js';
import { ExternalSubmissionDayModel } from './ExternalSubmissionDayModel.js';

export class SequelizeExternalSubmissionStatsStore
  implements IExternalSubmissionStatsStore
{
  async addToDay(day: string, amount: number): Promise<ExternalDayCount> {
    if (!Number.isInteger(amount) || amount < 1) {
      throw new Error('amount must be a positive integer');
    }

    const existing = await ExternalSubmissionDayModel.findByPk(day);
    if (existing) {
      await existing.increment('count', { by: amount });
      await existing.reload();
      return { day: existing.day, count: existing.count };
    }

    const created = await ExternalSubmissionDayModel.create({
      day,
      count: amount,
    });
    return { day: created.day, count: created.count };
  }

  async getCountsBetween(
    fromDay: string,
    toDay: string
  ): Promise<ExternalDayCount[]> {
    const rows = await ExternalSubmissionDayModel.findAll({
      where: {
        day: { [Op.gte]: fromDay, [Op.lte]: toDay },
      },
      order: [['day', 'ASC']],
    });

    return rows.map((row) => ({ day: row.day, count: row.count }));
  }
}
