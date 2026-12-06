import { Op } from 'sequelize';
import type {
  ExternalDayCount,
  IExternalSubmissionStatsStore,
} from '../../application/ports/IExternalSubmissionStatsStore.js';
import { ExternalSubmissionDayModel } from './ExternalSubmissionDayModel.js';

export class SequelizeExternalSubmissionStatsStore
  implements IExternalSubmissionStatsStore
{
  async adjustDay(day: string, amount: number): Promise<ExternalDayCount> {
    if (!Number.isInteger(amount) || amount === 0) {
      throw new Error('amount must be a non-zero integer');
    }

    const existing = await ExternalSubmissionDayModel.findByPk(day);
    if (!existing) {
      if (amount < 0) {
        return { day, count: 0 };
      }
      const created = await ExternalSubmissionDayModel.create({
        day,
        count: amount,
      });
      return { day: created.day, count: created.count };
    }

    const next = Math.max(0, existing.count + amount);
    existing.count = next;
    await existing.save();
    return { day: existing.day, count: existing.count };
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
