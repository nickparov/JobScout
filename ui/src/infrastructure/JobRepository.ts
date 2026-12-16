import { request } from './http/client';

export type JobStatus = 'PENDING' | 'SUBMITTED' | string;

export interface JobDto {
  id: string;
  source: string;
  title: string;
  company: string;
  status: JobStatus;
  location?: string;
  applicationUrl?: string;
  sourceUrl?: string;
  discoveredAt: string;
  updatedAt: string;
  postedAt?: string;
}

export interface JobsPageResponse {
  items: JobDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type SortBy = 'status' | 'discoveredAt';
export type SortDir = 'asc' | 'desc';

export type BatchJobAction = 'apply' | 'unmark' | 'remove';

export type BatchJobsResult =
  | { items: JobDto[] }
  | { deleted: number };

// HTTP adapter for the jobs module (board CRUD only).
export class JobRepository {
  listPage(params: {
    page: number;
    sortBy: SortBy;
    sortDir: SortDir;
    q?: string;
  }): Promise<JobsPageResponse> {
    const q = new URLSearchParams({
      page: String(params.page),
      sortBy: params.sortBy,
      sortDir: params.sortDir,
    });
    const search = params.q?.trim();
    if (search) q.set('q', search);
    return request<JobsPageResponse>(`/api/jobs?${q.toString()}`);
  }

  delete(id: string): Promise<void> {
    return request<void>(`/api/jobs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  markApplied(id: string): Promise<JobDto> {
    return request<JobDto>(`/api/jobs/${encodeURIComponent(id)}/apply`, {
      method: 'POST',
    });
  }

  unmarkPending(id: string): Promise<JobDto> {
    return request<JobDto>(`/api/jobs/${encodeURIComponent(id)}/unmark`, {
      method: 'POST',
    });
  }

  batch(ids: string[], action: BatchJobAction): Promise<BatchJobsResult> {
    return request<BatchJobsResult>('/api/jobs/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, action }),
    });
  }
}

export const jobRepository = new JobRepository();
