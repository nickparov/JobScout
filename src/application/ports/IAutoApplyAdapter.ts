export interface AutoApplyCredits {
  available: number;
  total: number;
  cadence?: string;
  nextRefreshAt?: string | null;
}

export interface AutoApplySettings {
  tailor: boolean;
  resumeAiSettings?: Record<string, unknown>;
}

export interface AutoApplyPreflight {
  complete: boolean;
  missingFields: string[];
  requiredFields: string[];
  credits: AutoApplyCredits;
  resumeId: string | null;
  settings: AutoApplySettings;
}

export interface AutoApplyMatchCandidate {
  postingId: string;
  title: string;
  company: string;
  url?: string;
  location?: string;
  autoApplyEnabled: boolean;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
}

export type TrackerStatus = 'SAVED' | 'APPLIED' | null;

export interface AutoApplySubmitResult {
  submissionId: string;
  postingId: string | null;
  status: string;
  pendingActionKind?: string | null;
  pendingActionToken?: string | null;
  applicationUrl?: string;
  failureReason?: string | null;
  finishedAt?: string | null;
}

export interface ListMatchesPage {
  items: AutoApplyMatchCandidate[];
  nextCursor?: string;
}

export type SearchWorkArrangement = 'REMOTE' | 'HYBRID' | 'IN_PERSON';

export interface ListSearchFilters {
  query: string;
  countries?: string[];
  locations?: string[];
  workArrangements?: SearchWorkArrangement[];
  excludeApplied?: boolean;
  appliedJobsRevision?: string | null;
  offset?: number;
  limit?: number;
  sort?: 'RELEVANCE' | 'NEWEST';
  signal?: AbortSignal;
}

export interface ListSearchPage {
  items: AutoApplyMatchCandidate[];
  nextOffset?: number | null;
  appliedJobsRevision?: string | null;
}

export interface AutoApplyPaceOptions {
  mcpMinDelayMs: number;
  mcpMaxDelayMs: number;
  signal?: AbortSignal;
}

export interface IAutoApplyAdapter {
  resolveTools(): Promise<void>;

  preflight(): Promise<AutoApplyPreflight>;

  /** Fresh Autopilot credit balance (settles holds). */
  getCredits(): Promise<AutoApplyCredits>;

  listMatchCandidates(options: {
    cursor?: string;
    limit?: number;
    signal?: AbortSignal;
  }): Promise<ListMatchesPage>;

  /**
   * Optional search fallback after matches exhaust.
   * Adapters that lack `search_jobs` may omit this method.
   */
  listSearchCandidates?(filters: ListSearchFilters): Promise<ListSearchPage>;

  getTrackerStatus(postingId: string): Promise<TrackerStatus>;

  submit(
    postingId: string,
    options: { resumeId: string | null; settings: AutoApplySettings }
  ): Promise<AutoApplySubmitResult>;

  confirmPending(submissionId: string, token: string): Promise<AutoApplySubmitResult>;

  pace(options: AutoApplyPaceOptions): Promise<void>;
}
