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

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export function fetchJobsPage(params: {
  page: number;
  sortBy: SortBy;
  sortDir: SortDir;
}): Promise<JobsPageResponse> {
  const q = new URLSearchParams({
    page: String(params.page),
    sortBy: params.sortBy,
    sortDir: params.sortDir,
  });
  return request<JobsPageResponse>(`/api/jobs?${q.toString()}`);
}

export function deleteJob(id: string): Promise<void> {
  return request<void>(`/api/jobs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function markApplied(id: string): Promise<JobDto> {
  return request<JobDto>(`/api/jobs/${encodeURIComponent(id)}/apply`, {
    method: 'POST',
  });
}

export function unmarkPending(id: string): Promise<JobDto> {
  return request<JobDto>(`/api/jobs/${encodeURIComponent(id)}/unmark`, {
    method: 'POST',
  });
}

export interface ImportUrlsResult {
  read: number;
  invalid: number;
  unique: number;
  inserted: number;
  rediscovered: number;
}

export interface SubmittedDayCount {
  date: string;
  count: number;
}

export interface SubmittedWeeklyStats {
  days: SubmittedDayCount[];
}

export function fetchSubmittedWeekly(): Promise<SubmittedWeeklyStats> {
  return request<SubmittedWeeklyStats>('/api/stats/submitted-weekly');
}

export type DiscoverRunStatus = 'running' | 'completed' | 'failed';

export interface DiscoverRunSnapshot {
  id: string;
  type: 'discover';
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
  error?: string;
  resultStatus?: string;
}

export function startDiscoverRun(limit: number): Promise<{ id: string }> {
  return request<{ id: string }>('/api/runs/discover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ limit }),
  });
}

export function fetchDiscoverRun(id: string): Promise<DiscoverRunSnapshot> {
  return request<DiscoverRunSnapshot>(`/api/runs/${encodeURIComponent(id)}`);
}

export type WritingKind = 'cover_letter' | 'welcome_message';

export interface WritingGenerateResult {
  text: string;
  kind: WritingKind;
}

export function generateWriting(params: {
  jobDescription: string;
  kind: WritingKind;
}): Promise<WritingGenerateResult> {
  return request<WritingGenerateResult>('/api/writing/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
}

export async function importUrlsFile(file: File): Promise<ImportUrlsResult> {
  const body = new FormData();
  body.append('file', file);

  const res = await fetch(`${API_BASE}/api/jobs/import-urls`, {
    method: 'POST',
    body,
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  return (await res.json()) as ImportUrlsResult;
}
