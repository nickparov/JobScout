import { request } from './http/client';

export interface SubmittedDayCount {
  date: string;
  count: number;
  external: number;
}

export type StatsGrain = 'day' | 'week' | 'month';

export interface SubmittedPeriodStats {
  grain: StatsGrain;
  anchor: string;
  from: string;
  to: string;
  days: SubmittedDayCount[];
  today: string;
  externalToday: number;
}

export interface ExternalSubmissionsResult {
  day: string;
  count: number;
}

export type ExternalAdjustAction = 'increase' | 'decrease';

// HTTP adapter for the stats module (period charts + external counters).
export class StatsRepository {
  getSubmittedPeriod(query: {
    grain: StatsGrain;
    anchor?: string;
  }): Promise<SubmittedPeriodStats> {
    const params = new URLSearchParams({ grain: query.grain });
    if (query.anchor) params.set('anchor', query.anchor);
    return request<SubmittedPeriodStats>(`/api/stats/submitted?${params}`);
  }

  adjustExternal(
    value: number,
    action: ExternalAdjustAction
  ): Promise<ExternalSubmissionsResult> {
    return request<ExternalSubmissionsResult>('/api/stats/external', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value, action }),
    });
  }
}

export const statsRepository = new StatsRepository();
