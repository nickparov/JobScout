/**
 * Concise string helpers for agent step/tool lifecycle logs.
 * Truncate aggressively — never dump page HTML or full candidate payloads.
 */

const MAX_SUMMARY_CHARS = 220;

function truncate(value: string, max = MAX_SUMMARY_CHARS): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value != null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

/** Pull a few high-signal tool args into a one-line suffix. */
export function summarizeToolInput(input: unknown): string {
  const obj = asRecord(input);
  if (!obj) return '';

  const parts: string[] = [];
  if (typeof obj.query === 'string') parts.push(`query="${truncate(obj.query, 80)}"`);
  if (typeof obj.sourceId === 'string') parts.push(`sourceId=${obj.sourceId}`);
  if (typeof obj.url === 'string') parts.push(`url=${truncate(obj.url, 100)}`);
  if (typeof obj.applicationUrl === 'string') {
    parts.push(`applicationUrl=${truncate(obj.applicationUrl, 100)}`);
  }
  if (typeof obj.evidenceRef === 'string') parts.push(`evidenceRef=${obj.evidenceRef}`);
  if (typeof obj.limit === 'number') parts.push(`limit=${obj.limit}`);
  if (typeof obj.reason === 'string') parts.push(`reason="${truncate(obj.reason, 80)}"`);
  if (Array.isArray(obj.jobs)) parts.push(`jobs=${obj.jobs.length}`);
  if (Array.isArray(obj.allowedDomains) && obj.allowedDomains.length > 0) {
    parts.push(`domains=${obj.allowedDomains.length}`);
  }

  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
}

/** Short result/error summary for onToolExecutionEnd. */
export function summarizeToolOutput(toolOutput: {
  type: string;
  output?: unknown;
  error?: unknown;
}): string {
  if (toolOutput.type === 'tool-error') {
    const err =
      toolOutput.error instanceof Error
        ? toolOutput.error.message
        : String(toolOutput.error ?? 'unknown error');
    return ` error=${truncate(err)}`;
  }

  const output = toolOutput.output;
  const obj = asRecord(output);
  if (!obj) {
    if (output == null) return '';
    return ` ${truncate(JSON.stringify(output))}`;
  }

  const parts: string[] = [];
  if (typeof obj.error === 'string') parts.push(`error=${obj.error}`);
  if (Array.isArray(obj.candidates)) parts.push(`candidates=${obj.candidates.length}`);
  if (typeof obj.retrieved === 'number') parts.push(`retrieved=${obj.retrieved}`);
  if (Array.isArray(obj.sources)) parts.push(`sources=${obj.sources.length}`);
  if (Array.isArray(obj.results)) parts.push(`results=${obj.results.length}`);
  if (Array.isArray(obj.outcomes)) {
    const counts = new Map<string, number>();
    for (const item of obj.outcomes) {
      const rec = asRecord(item);
      const key = typeof rec?.outcome === 'string' ? rec.outcome : 'UNKNOWN';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const summary = [...counts.entries()]
      .map(([k, v]) => `${k}=${v}`)
      .join(',');
    parts.push(`outcomes=${summary || obj.outcomes.length}`);
  }
  if (typeof obj.exists === 'boolean') parts.push(`exists=${obj.exists}`);
  if (typeof obj.status === 'string') parts.push(`status=${obj.status}`);
  if (typeof obj.evidenceRef === 'string') parts.push(`evidenceRef=${obj.evidenceRef}`);
  if (typeof obj.accepted === 'boolean') parts.push(`accepted=${obj.accepted}`);
  if (typeof obj.pendingInserted === 'number') {
    parts.push(`pending=${obj.pendingInserted}`);
  }
  if (typeof obj.wouldInsert === 'number') parts.push(`wouldInsert=${obj.wouldInsert}`);

  if (parts.length === 0) {
    const keys = Object.keys(obj).slice(0, 6).join(',');
    return keys ? ` keys=${keys}` : '';
  }
  return ` ${parts.join(' ')}`;
}

export function formatProgressBrief(counters: {
  pendingInserted: number;
  needsReview: number;
  skipped: number;
  webSearches: number;
  sourceCalls: number;
  estimatedCostUsd: number;
  wouldInsert?: number;
  dryRun?: boolean;
}): string {
  const pending = counters.dryRun
    ? (counters.wouldInsert ?? 0)
    : counters.pendingInserted;
  return (
    `pending=${pending} review=${counters.needsReview} skipped=${counters.skipped} ` +
    `web=${counters.webSearches} source=${counters.sourceCalls} cost~$${counters.estimatedCostUsd}`
  );
}
