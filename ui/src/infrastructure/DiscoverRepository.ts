import { request } from './http/client';

export type DiscoverRunStatus =
  | 'running'
  | 'cancelling'
  | 'completed'
  | 'failed';

export type DiscoverRunType = 'discover';

export type DiscoverLogLevel = 'info' | 'warn' | 'error';

export interface DiscoverRunLogEvent {
  id: string;
  seq: number;
  createdAt: string;
  level: DiscoverLogLevel;
  message: string;
}

export interface DiscoverRunSummary {
  id: string;
  type: DiscoverRunType;
  status: DiscoverRunStatus;
  startedAt: string;
  finishedAt?: string;
  counters: {
    inserted: number;
    rediscovered: number;
    filteredOut: number;
    duplicates: number;
  };
  error?: string;
  resultStatus?: string;
}

export interface DiscoverRunSnapshot {
  id: string;
  type: DiscoverRunType;
  status: DiscoverRunStatus;
  startedAt: string;
  finishedAt?: string;
  counters: {
    inserted: number;
    rediscovered: number;
    filteredOut: number;
    duplicates: number;
  };
  log: string[];
  events: DiscoverRunLogEvent[];
  error?: string;
  resultStatus?: string;
  dryRun?: boolean;
  config?: Record<string, unknown>;
}

export type DiscoveryLocationMode = 'CHICAGO' | 'US_REMOTE' | 'US_HYBRID';

export interface DiscoverRunInsertedJob {
  id: string;
  title: string;
  company: string;
  status: string;
  location?: string;
  applicationUrl?: string;
  insertedAt: string;
}

// HTTP adapter for the discovers module under /api/discovers.
export class DiscoverRepository {
  start(
    limit: number,
    locationMode: DiscoveryLocationMode = 'CHICAGO'
  ): Promise<{ id: string }> {
    return request<{ id: string }>('/api/discovers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ limit, locationMode }),
    });
  }

  async listDiscovers(limit = 50): Promise<DiscoverRunSummary[]> {
    const { discovers } = await request<{ discovers: DiscoverRunSummary[] }>(
      `/api/discovers?limit=${limit}`
    );
    return discovers;
  }

  getDiscover(id: string): Promise<DiscoverRunSnapshot> {
    return request<DiscoverRunSnapshot>(
      `/api/discovers/${encodeURIComponent(id)}`
    );
  }

  async listInsertedJobs(discoverId: string): Promise<DiscoverRunInsertedJob[]> {
    const { items } = await request<{ items: DiscoverRunInsertedJob[] }>(
      `/api/discovers/${encodeURIComponent(discoverId)}/jobs`
    );
    return items;
  }

  cancel(id: string): Promise<DiscoverRunSnapshot> {
    return request<DiscoverRunSnapshot>(
      `/api/discovers/${encodeURIComponent(id)}/cancel`,
      { method: 'POST' }
    );
  }
}

export const discoverRepository = new DiscoverRepository();
