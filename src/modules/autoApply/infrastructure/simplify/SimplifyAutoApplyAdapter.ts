import type {
  AutoApplyCredits,
  AutoApplyMatchCandidate,
  AutoApplyPreflight,
  AutoApplySettings,
  AutoApplySubmitResult,
  IAutoApplyAdapter,
  ListMatchesPage,
  ListSearchFilters,
  ListSearchPage,
  TrackerStatus,
  AutoApplyPaceOptions,
} from '../../application/ports/IAutoApplyAdapter.js';
import type { IMcpClient } from '../../application/ports/IMcpClient.js';
import {
  AutoApplyError,
  AutoApplyErrorCode,
} from '../../domain/errors/AutoApplyError.js';
import { logger } from '../../../../platform/logging/logger.js';
import { sleepWithJitter } from '../../../../platform/util/sleep.js';
import { SimplifyToolRegistry } from './SimplifyToolRegistry.js';
import {
  extractAppliedJobsRevision,
  extractContinuation,
  extractJobRecords,
  extractToolText,
  isToolErrorResult,
  unwrapToolResult,
  wrapReq,
} from './simplify.schemas.js';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function summarizeUnknown(value: unknown): string {
  if (typeof value === 'string') return value.slice(0, 500);
  try {
    return JSON.stringify(value).slice(0, 500);
  } catch {
    return String(value);
  }
}

function unwrapOrThrowToolError(raw: unknown, toolLabel: string): unknown {
  if (isToolErrorResult(raw)) {
    const text = extractToolText(raw) ?? summarizeUnknown(unwrapToolResult(raw));
    throw new AutoApplyError(
      AutoApplyErrorCode.SUBMIT_FAILED,
      `${toolLabel} failed: ${text}`,
      { details: { raw } }
    );
  }
  return unwrapToolResult(raw);
}

function mapSubmitResult(payload: unknown): AutoApplySubmitResult {
  const obj = asRecord(payload);
  const nested = asRecord(obj.result ?? obj.data ?? obj.application);
  const source = obj.submission_id || obj.submissionId ? obj : nested;
  const submissionId = source.submission_id ?? source.submissionId;
  if (typeof submissionId !== 'string' || submissionId.length === 0) {
    throw new AutoApplyError(
      AutoApplyErrorCode.SUBMIT_FAILED,
      `auto_apply response missing submission_id: ${summarizeUnknown(payload)}`,
      { details: { payload } }
    );
  }
  const postingIdRaw = source.posting_id ?? source.postingId;
  return {
    submissionId,
    postingId: typeof postingIdRaw === 'string' ? postingIdRaw : null,
    status: String(source.status ?? 'unknown'),
    pendingActionKind:
      (source.pending_action_kind as string | null | undefined) ??
      (source.pendingActionKind as string | null | undefined) ??
      null,
    pendingActionToken:
      (source.pending_action_token as string | null | undefined) ??
      (source.pendingActionToken as string | null | undefined) ??
      null,
    ...(typeof source.application_url === 'string'
      ? { applicationUrl: source.application_url }
      : typeof source.applicationUrl === 'string'
        ? { applicationUrl: source.applicationUrl }
        : {}),
    failureReason:
      (source.failure_reason as string | null | undefined) ??
      (source.failureReason as string | null | undefined) ??
      null,
    finishedAt:
      (source.finished_at as string | null | undefined) ??
      (source.finishedAt as string | null | undefined) ??
      null,
  };
}

/** Keep only fields accepted by auto_apply_to_job settings schema. */
function sanitizeAutoApplySettings(
  settings: AutoApplySettings
): Record<string, unknown> | undefined {
  if (!settings.tailor) return undefined;
  const raw = settings.resumeAiSettings;
  if (!raw || typeof raw !== 'object') return undefined;
  const resumeAiSettings: Record<string, unknown> = {
    keyword_distribution: raw.keyword_distribution,
    measurable_results: raw.measurable_results,
    summary_format: raw.summary_format,
    auto_update_headline: raw.auto_update_headline,
    add_missing_keywords_to_skills: raw.add_missing_keywords_to_skills,
    prompt: raw.prompt ?? null,
  };
  const required = [
    'keyword_distribution',
    'measurable_results',
    'summary_format',
    'auto_update_headline',
    'add_missing_keywords_to_skills',
    'prompt',
  ];
  if (required.some((key) => resumeAiSettings[key] === undefined)) {
    return undefined;
  }
  return { tailor: true, resume_ai_settings: resumeAiSettings };
}

function mapMatch(raw: unknown): AutoApplyMatchCandidate | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = asRecord(raw);
  const postingId = obj.id ?? obj.posting_id ?? obj.job_posting_id;
  const title = obj.title;
  const company =
    typeof obj.company === 'string'
      ? obj.company
      : obj.company && typeof obj.company === 'object'
        ? String((obj.company as { name?: unknown }).name ?? '')
        : '';
  if (typeof postingId !== 'string' || typeof title !== 'string' || !company) {
    return null;
  }

  const autoApplyEnabled =
    obj.auto_apply_enabled === true || obj.autoApplyEnabled === true;

  const locations = Array.isArray(obj.locations)
    ? obj.locations.filter((v): v is string => typeof v === 'string')
    : undefined;

  return {
    postingId,
    title,
    company,
    autoApplyEnabled,
    ...(typeof obj.url === 'string' ? { url: obj.url } : {}),
    ...(locations && locations.length > 0 ? { location: locations.join(', ') } : {}),
    ...(typeof obj.min_salary === 'number' ? { salaryMin: obj.min_salary } : {}),
    ...(typeof obj.max_salary === 'number' ? { salaryMax: obj.max_salary } : {}),
    ...(typeof obj.currency === 'string' ? { salaryCurrency: obj.currency } : {}),
  };
}

export class SimplifyAutoApplyAdapter implements IAutoApplyAdapter {
  private callCount = 0;

  constructor(
    private readonly mcpClient: IMcpClient,
    private readonly toolRegistry: SimplifyToolRegistry
  ) {}

  async resolveTools(): Promise<void> {
    const tools = await this.mcpClient.listTools();
    this.toolRegistry.resolve(tools);
    this.toolRegistry.assertAutoApplyAvailable();
    this.callCount = 0;
  }

  async preflight(): Promise<AutoApplyPreflight> {
    const ops = this.toolRegistry.getAutoApplyOperations();

    const requirementsRaw = await this.mcpClient.callTool(
      ops.getRequirements!,
      wrapReq({})
    );
    const requirements = asRecord(unwrapToolResult(requirementsRaw));

    const credits = await this.getCredits();

    const settingsRaw = await this.mcpClient.callTool(ops.getSettings!, wrapReq({}));
    const settingsPayload = asRecord(unwrapToolResult(settingsRaw));
    const settingsObj = asRecord(settingsPayload.settings ?? settingsPayload);

    const resumesRaw = await this.mcpClient.callTool(
      ops.listResumes!,
      wrapReq({ limit: 20, offset: 0 })
    );
    const resumesPayload = asRecord(unwrapToolResult(resumesRaw));
    const items = Array.isArray(resumesPayload.items) ? resumesPayload.items : [];
    const defaultResume = items.find(
      (item) => item && typeof item === 'object' && (item as { default?: boolean }).default
    ) as { id?: string } | undefined;
    const firstResume = items[0] as { id?: string } | undefined;
    const resumeId =
      (typeof defaultResume?.id === 'string' ? defaultResume.id : null) ??
      (typeof firstResume?.id === 'string' ? firstResume.id : null);

    const resumeAiSettings = asRecord(settingsObj.resume_ai_settings);
    const settings: AutoApplySettings = {
      tailor: settingsObj.tailor === true,
      ...(Object.keys(resumeAiSettings).length > 0
        ? { resumeAiSettings }
        : {}),
    };

    const missingFields = Array.isArray(requirements.missing_fields)
      ? requirements.missing_fields.map(String)
      : [];
    const requiredFields = Array.isArray(requirements.required_fields)
      ? requirements.required_fields.map(String)
      : [];

    return {
      complete: requirements.complete === true,
      missingFields,
      requiredFields,
      credits,
      resumeId,
      settings,
    };
  }

  async getCredits(): Promise<AutoApplyCredits> {
    const ops = this.toolRegistry.getAutoApplyOperations();
    const creditsRaw = await this.mcpClient.callTool(ops.getCredits!, wrapReq({}));
    const creditsPayload = asRecord(unwrapToolResult(creditsRaw));
    return {
      available: Number(creditsPayload.available ?? 0),
      total: Number(creditsPayload.total ?? 0),
      ...(typeof creditsPayload.cadence === 'string'
        ? { cadence: creditsPayload.cadence }
        : {}),
      nextRefreshAt:
        (creditsPayload.next_refresh_at as string | null | undefined) ?? null,
    };
  }

  async listMatchCandidates(options: {
    cursor?: string;
    limit?: number;
    signal?: AbortSignal;
  }): Promise<ListMatchesPage> {
    if (options.signal?.aborted) {
      throw new AutoApplyError(AutoApplyErrorCode.CANCELLED, 'Auto-apply cancelled');
    }
    const ops = this.toolRegistry.getAutoApplyOperations();
    const limit = Math.min(25, Math.max(10, options.limit ?? 25));
    const req: Record<string, unknown> = { limit };
    if (options.cursor) req.cursor = options.cursor;

    const raw = await this.mcpClient.callTool(ops.getMatches!, wrapReq(req));
    const payload = unwrapToolResult(raw);
    const items = extractJobRecords(payload)
      .map(mapMatch)
      .filter((item): item is AutoApplyMatchCandidate => item !== null);

    const continuation = extractContinuation(payload);
    return {
      items,
      ...(continuation.kind === 'cursor' ? { nextCursor: continuation.cursor } : {}),
    };
  }

  async listSearchCandidates(filters: ListSearchFilters): Promise<ListSearchPage> {
    if (filters.signal?.aborted) {
      throw new AutoApplyError(AutoApplyErrorCode.CANCELLED, 'Auto-apply cancelled');
    }
    const ops = this.toolRegistry.getAutoApplyOperations();
    if (!ops.searchJobs) {
      throw new AutoApplyError(
        AutoApplyErrorCode.TOOL_NOT_AVAILABLE,
        'search_jobs is not available'
      );
    }

    const limit = Math.min(25, Math.max(1, filters.limit ?? 25));
    const req: Record<string, unknown> = {
      query: filters.query,
      limit,
      offset: filters.offset ?? 0,
      sort: filters.sort ?? 'NEWEST',
    };
    if (filters.countries && filters.countries.length > 0) {
      req.countries = filters.countries;
    }
    if (filters.locations && filters.locations.length > 0) {
      req.locations = filters.locations;
    }
    if (filters.workArrangements && filters.workArrangements.length > 0) {
      req.work_arrangements = filters.workArrangements;
    }
    if (filters.excludeApplied !== undefined) {
      req.exclude_applied = filters.excludeApplied;
    }
    if (filters.appliedJobsRevision) {
      req.applied_jobs_revision = filters.appliedJobsRevision;
    }

    const raw = await this.mcpClient.callTool(ops.searchJobs, wrapReq(req));
    const payload = unwrapToolResult(raw);
    const items = extractJobRecords(payload)
      .map(mapMatch)
      .filter((item): item is AutoApplyMatchCandidate => item !== null);

    const continuation = extractContinuation(payload);
    const revision = extractAppliedJobsRevision(payload);

    return {
      items,
      nextOffset: continuation.kind === 'offset' ? continuation.offset : null,
      appliedJobsRevision: revision,
    };
  }

  async getTrackerStatus(postingId: string): Promise<TrackerStatus> {
    const ops = this.toolRegistry.getAutoApplyOperations();
    if (!ops.getTrackerStatus) return null;

    try {
      const raw = await this.mcpClient.callTool(
        ops.getTrackerStatus,
        wrapReq({ posting_id: postingId })
      );
      const payload = asRecord(unwrapToolResult(raw));
      const status = payload.status;
      if (status === 'APPLIED' || status === 'SAVED') return status;
      return null;
    } catch (error) {
      logger.warn(
        { postingId, err: error instanceof Error ? error.message : String(error) },
        'get_job_tracker_status failed; continuing'
      );
      return null;
    }
  }

  async submit(
    postingId: string,
    options: { resumeId: string | null; settings: AutoApplySettings }
  ): Promise<AutoApplySubmitResult> {
    const ops = this.toolRegistry.getAutoApplyOperations();
    // Prefer posting_id (+ optional resume_id). Live schema: omitted settings use
    // saved Autopilot defaults. Echoing get_auto_apply_settings can violate
    // additionalProperties and yield an error payload without submission_id.
    const req: Record<string, unknown> = {
      posting_id: postingId,
    };
    if (options.resumeId) {
      req.resume_id = options.resumeId;
    }

    const settings = sanitizeAutoApplySettings(options.settings);
    if (settings?.tailor === true) {
      req.settings = settings;
    }

    const raw = await this.mcpClient.callTool(ops.autoApply!, wrapReq(req));
    logger.debug(
      { postingId, reqKeys: Object.keys(req) },
      'Calling auto_apply_to_job'
    );
    return mapSubmitResult(unwrapOrThrowToolError(raw, 'auto_apply_to_job'));
  }

  async confirmPending(
    submissionId: string,
    token: string
  ): Promise<AutoApplySubmitResult> {
    const ops = this.toolRegistry.getAutoApplyOperations();
    if (!ops.confirmAction) {
      throw new AutoApplyError(
        AutoApplyErrorCode.TOOL_NOT_AVAILABLE,
        'confirm_application_action is not available'
      );
    }
    const raw = await this.mcpClient.callTool(
      ops.confirmAction,
      wrapReq({ submission_id: submissionId, token })
    );
    return mapSubmitResult(unwrapOrThrowToolError(raw, 'confirm_application_action'));
  }

  async pace(options: AutoApplyPaceOptions): Promise<void> {
    this.callCount += 1;
    if (this.callCount === 1) return;

    const min = options.mcpMinDelayMs;
    const max = options.mcpMaxDelayMs;
    if (min <= 0 && max <= 0) return;

    const waited = await sleepWithJitter(min, max, options.signal);
    logger.info(
      { waitedMs: waited },
      `Waiting ${(waited / 1000).toFixed(1)}s before next MCP request…`
    );
  }
}
