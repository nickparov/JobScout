import { JobStatus } from '../../domain/enums/JobStatus.js';
import type { IJobRepository } from '../ports/IJobRepository.js';

export interface SubmittedDayCount {
  date: string;
  count: number;
}

export interface SubmittedWeeklyStats {
  days: SubmittedDayCount[];
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Last 7 local calendar days (oldest → newest), SUBMITTED counted by updatedAt. */
export class GetSubmittedWeeklyStats {
  constructor(private readonly repository: IJobRepository) {}

  async execute(now: Date = new Date()): Promise<SubmittedWeeklyStats> {
    const today = startOfLocalDay(now);
    const windowStart = new Date(today);
    windowStart.setDate(windowStart.getDate() - 6);

    const days: SubmittedDayCount[] = [];
    const counts = new Map<string, number>();
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(windowStart);
      d.setDate(windowStart.getDate() + i);
      const key = dayKey(d);
      counts.set(key, 0);
      days.push({ date: key, count: 0 });
    }

    const submitted = await this.repository.findByStatus(JobStatus.SUBMITTED);
    for (const job of submitted) {
      const key = dayKey(job.updatedAt);
      if (!counts.has(key)) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    for (const day of days) {
      day.count = counts.get(day.date) ?? 0;
    }

    return { days };
  }
}
