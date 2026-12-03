import { z } from 'zod';

/**
 * Schemas aligned to live Simplify MCP tools (docs/simplify-mcp-capabilities.live.json).
 */

export const SimplifyJobRecordSchema = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    jobId: z.union([z.string(), z.number()]).optional(),
    job_posting_id: z.union([z.string(), z.number()]).optional(),
    externalId: z.union([z.string(), z.number()]).optional(),
    title: z.string().optional(),
    jobTitle: z.string().optional(),
    job_posting_title: z.string().optional(),
    name: z.string().optional(),
    company: z.union([z.string(), z.object({ name: z.string().optional() }).passthrough()]).optional(),
    companyName: z.string().optional(),
    employer: z.string().optional(),
    location: z.string().optional(),
    locations: z.array(z.string()).optional(),
    job_posting_location: z.string().optional(),
    workplaceType: z.string().optional(),
    workType: z.string().optional(),
    work_arrangement: z.string().optional(),
    remote: z.union([z.boolean(), z.string()]).optional(),
    hybrid: z.union([z.boolean(), z.string()]).optional(),
    employmentType: z.string().optional(),
    job_type: z.string().optional(),
    salaryMin: z.number().optional(),
    salaryMax: z.number().optional(),
    min_salary: z.number().nullable().optional(),
    max_salary: z.number().nullable().optional(),
    salary_low: z.number().nullable().optional(),
    salary_high: z.number().nullable().optional(),
    salaryCurrency: z.string().optional(),
    currency: z.string().nullable().optional(),
    currency_type: z.string().nullable().optional(),
    salary: z
      .object({
        min: z.number().optional(),
        max: z.number().optional(),
        currency: z.string().optional(),
      })
      .optional(),
    sponsorship: z.string().optional(),
    visaSponsorship: z.union([z.boolean(), z.string()]).optional(),
    sponsors_h1b: z.boolean().nullable().optional(),
    url: z.string().optional(),
    sourceUrl: z.string().optional(),
    simplifyUrl: z.string().optional(),
    job_posting_url: z.string().optional(),
    applicationUrl: z.string().optional(),
    applyUrl: z.string().optional(),
    externalApplyUrl: z.string().optional(),
    postedAt: z.string().optional(),
    posted_at: z.string().optional(),
    createdAt: z.string().optional(),
    active: z.boolean().optional(),
    auto_apply_enabled: z.boolean().optional(),
    autoApplyEnabled: z.boolean().optional(),
  })
  .passthrough();

export type SimplifyJobRecord = z.infer<typeof SimplifyJobRecordSchema>;

export const SimplifyListResultSchema = z
  .object({
    items: z.array(z.unknown()).optional(),
    jobs: z.array(z.unknown()).optional(),
    matches: z.array(z.unknown()).optional(),
    results: z.array(z.unknown()).optional(),
    data: z.array(z.unknown()).optional(),
    next_cursor: z.string().nullable().optional(),
    nextCursor: z.string().nullable().optional(),
    cursor: z.string().nullable().optional(),
    cursor_reset: z.boolean().optional(),
    next_offset: z.number().nullable().optional(),
    nextOffset: z.number().nullable().optional(),
    offset: z.number().optional(),
    total: z.number().optional(),
    hasMore: z.boolean().optional(),
    applied_jobs_revision: z.string().nullable().optional(),
    appliedJobsRevision: z.string().nullable().optional(),
  })
  .passthrough();

export function extractAppliedJobsRevision(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const parsed = SimplifyListResultSchema.safeParse(payload);
  if (!parsed.success) return null;
  const data = parsed.data;
  if (typeof data.applied_jobs_revision === 'string') return data.applied_jobs_revision;
  if (typeof data.appliedJobsRevision === 'string') return data.appliedJobsRevision;
  return null;
}

export function extractJobRecords(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;

  const parsed = SimplifyListResultSchema.safeParse(payload);
  if (!parsed.success) return [];

  const data = parsed.data;
  return (
    data.items ??
    data.jobs ??
    data.matches ??
    data.results ??
    data.data ??
    []
  );
}

export type Continuation =
  | { kind: 'cursor'; cursor: string; hasMore: true }
  | { kind: 'offset'; offset: number; hasMore: true }
  | { kind: 'done'; hasMore: false };

export function extractContinuation(payload: unknown): Continuation {
  if (!payload || typeof payload !== 'object') {
    return { kind: 'done', hasMore: false };
  }
  const parsed = SimplifyListResultSchema.safeParse(payload);
  if (!parsed.success) return { kind: 'done', hasMore: false };
  const data = parsed.data;

  const nextCursor =
    (typeof data.next_cursor === 'string' && data.next_cursor) ||
    (typeof data.nextCursor === 'string' && data.nextCursor) ||
    undefined;
  if (nextCursor) {
    return { kind: 'cursor', cursor: nextCursor, hasMore: true };
  }

  if (typeof data.next_offset === 'number') {
    return { kind: 'offset', offset: data.next_offset, hasMore: true };
  }
  if (typeof data.nextOffset === 'number') {
    return { kind: 'offset', offset: data.nextOffset, hasMore: true };
  }

  return { kind: 'done', hasMore: false };
}

/** Collect text blocks from an MCP CallToolResult. */
export function extractToolText(result: unknown): string | undefined {
  if (!result || typeof result !== 'object') return undefined;
  const record = result as Record<string, unknown>;
  if (!Array.isArray(record.content)) return undefined;
  const texts = record.content
    .map((block) => {
      if (block && typeof block === 'object' && 'text' in block) {
        return String((block as { text: unknown }).text);
      }
      return null;
    })
    .filter((t): t is string => t !== null);
  if (texts.length === 0) return undefined;
  return texts.join('\n');
}

export function isToolErrorResult(result: unknown): boolean {
  return Boolean(
    result && typeof result === 'object' && (result as { isError?: unknown }).isError === true
  );
}

/** Parse MCP tool call content which may wrap JSON in text content blocks. */
export function unwrapToolResult(result: unknown): unknown {
  if (!result || typeof result !== 'object') return result;
  const record = result as Record<string, unknown>;

  if ('structuredContent' in record && record.structuredContent !== undefined) {
    return record.structuredContent;
  }

  const text = extractToolText(result);
  if (text !== undefined) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }

  return result;
}

/** Live Simplify tools require top-level `{ req: ... }` only. */
export function wrapReq(req: Record<string, unknown> = {}): { req: Record<string, unknown> } {
  return { req };
}
