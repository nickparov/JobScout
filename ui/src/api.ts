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

export type BatchJobAction = 'apply' | 'unmark' | 'remove';

export type BatchJobsResult =
  | { items: JobDto[] }
  | { deleted: number };

export function batchJobs(
  ids: string[],
  action: BatchJobAction
): Promise<BatchJobsResult> {
  return request<BatchJobsResult>('/api/jobs/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, action }),
  });
}

export interface ImportUrlsResult {
  read: number;
  invalid: number;
  unique: number;
  inserted: number;
  rediscovered: number;
}

export interface ImportJobsResult {
  read: number;
  invalid: number;
  repaired: number;
  duplicates: number;
  unique: number;
  inserted: number;
  rediscovered: number;
  uploadId?: string;
}

export type JsonImportUploadStatus = 'running' | 'completed' | 'failed';

export interface JsonImportUploadCounters {
  read: number;
  invalid: number;
  repaired: number;
  duplicates: number;
  unique: number;
  inserted: number;
  rediscovered: number;
}

export interface JsonImportUploadSummary {
  id: string;
  label: string;
  status: JsonImportUploadStatus;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  counters: JsonImportUploadCounters;
  repairBatchSize: number;
  repairConcurrency: number;
  updatedAt: string;
}

export interface JsonImportUploadEvent {
  id: string;
  uploadId: string;
  seq: number;
  createdAt: string;
  level: 'info' | 'warn' | 'error';
  step: string;
  eventType: string;
  message: string;
  payload: Record<string, unknown> | null;
}

export interface JsonImportUploadDetail extends JsonImportUploadSummary {
  events: JsonImportUploadEvent[];
}

export function fetchImportUploads(
  limit = 50
): Promise<{ runs: JsonImportUploadSummary[] }> {
  return request<{ runs: JsonImportUploadSummary[] }>(
    `/api/jobs/import-uploads?limit=${limit}`
  );
}

export function fetchImportUpload(
  id: string
): Promise<JsonImportUploadDetail> {
  return request<JsonImportUploadDetail>(
    `/api/jobs/import-uploads/${encodeURIComponent(id)}`
  );
}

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

export interface SubmittedWeeklyStats {
  days: SubmittedDayCount[];
}

export function fetchSubmittedPeriod(query: {
  grain: StatsGrain;
  anchor?: string;
}): Promise<SubmittedPeriodStats> {
  const params = new URLSearchParams({ grain: query.grain });
  if (query.anchor) params.set('anchor', query.anchor);
  return request<SubmittedPeriodStats>(`/api/stats/submitted?${params}`);
}

export function fetchSubmittedWeekly(): Promise<SubmittedWeeklyStats> {
  return request<SubmittedWeeklyStats>('/api/stats/submitted-weekly');
}

export interface ExternalSubmissionsResult {
  day: string;
  count: number;
}

/** Add outside-app submissions to today's external day counter. */
export function addExternalSubmissions(
  count: number
): Promise<ExternalSubmissionsResult> {
  return request<ExternalSubmissionsResult>(
    '/api/stats/external-submissions/increase',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count }),
    }
  );
}

/** Subtract outside-app submissions from today (floored at 0). */
export function decreaseExternalSubmissions(
  count: number
): Promise<ExternalSubmissionsResult> {
  return request<ExternalSubmissionsResult>(
    '/api/stats/external-submissions/decrease',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count }),
    }
  );
}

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

export function startDiscoverRun(
  limit: number,
  locationMode: DiscoveryLocationMode = 'CHICAGO'
): Promise<{ id: string }> {
  return request<{ id: string }>('/api/runs/discover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ limit, locationMode }),
  });
}

export function fetchDiscoverRuns(
  limit = 50
): Promise<{ runs: DiscoverRunSummary[] }> {
  return request<{ runs: DiscoverRunSummary[] }>(
    `/api/runs?limit=${limit}`
  );
}

export function fetchDiscoverRun(id: string): Promise<DiscoverRunSnapshot> {
  return request<DiscoverRunSnapshot>(`/api/runs/${encodeURIComponent(id)}`);
}

export interface DiscoverRunInsertedJob {
  id: string;
  title: string;
  company: string;
  status: string;
  location?: string;
  applicationUrl?: string;
  insertedAt: string;
}

export function fetchDiscoverRunJobs(
  runId: string
): Promise<{ items: DiscoverRunInsertedJob[] }> {
  return request<{ items: DiscoverRunInsertedJob[] }>(
    `/api/runs/${encodeURIComponent(runId)}/jobs`
  );
}

export function cancelDiscoverRun(id: string): Promise<DiscoverRunSnapshot> {
  return request<DiscoverRunSnapshot>(
    `/api/runs/${encodeURIComponent(id)}/cancel`,
    { method: 'POST' }
  );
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

async function postImportFile<T>(path: string, file: File): Promise<T> {
  const body = new FormData();
  body.append('file', file);

  const res = await fetch(`${API_BASE}${path}`, {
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

  return (await res.json()) as T;
}

export function importUrlsFile(file: File): Promise<ImportUrlsResult> {
  return postImportFile<ImportUrlsResult>('/api/jobs/import-urls', file);
}

export function importJobsFile(file: File): Promise<ImportJobsResult> {
  return postImportFile<ImportJobsResult>('/api/jobs/import-jobs', file);
}
