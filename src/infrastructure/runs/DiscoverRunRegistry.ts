import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';

export type RunStatus = 'running' | 'cancelling' | 'completed' | 'failed';

export type DiscoverRunType = 'discover' | 'discover-agent';

export interface DiscoverRunCounters {
  inserted: number;
  rediscovered: number;
  filteredOut: number;
  duplicates: number;
  pendingInserted?: number;
  needsReview?: number;
  skipped?: number;
  rejected?: number;
  webSearches?: number;
  sourceCalls?: number;
  pageInspections?: number;
  fitEvaluations?: number;
  estimatedCostUsd?: number;
  wouldInsert?: number;
  wouldReview?: number;
  wouldSkip?: number;
}

export interface DiscoverRunSnapshot {
  id: string;
  type: DiscoverRunType;
  status: RunStatus;
  startedAt: string;
  finishedAt?: string;
  counters: DiscoverRunCounters;
  log: string[];
  error?: string;
  resultStatus?: string;
  dryRun?: boolean | undefined;
  config?: Record<string, unknown> | undefined;
}

const MAX_LOG = 200;
const LOG_FLUSH_EVERY = 100;

interface DiscoverRunRow {
  id: string;
  type: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  dry_run: number;
  result_status: string | null;
  error: string | null;
  config_json: string | null;
  counters_json: string | null;
  log_text: string;
}

export class DiscoverRunRegistry {
  private activeId: string | undefined;
  private readonly runs = new Map<string, DiscoverRunSnapshot>();
  private readonly abortControllers = new Map<string, AbortController>();
  private readonly logBuffers = new Map<string, string[]>();

  constructor(private readonly db: Database.Database | null = null) {}

  get(id: string): DiscoverRunSnapshot | undefined {
    const run = this.runs.get(id);
    if (run) {
      return {
        ...run,
        counters: { ...run.counters },
        log: [...run.log],
        ...(run.config ? { config: { ...run.config } } : {}),
      };
    }
    return this.loadFromDb(id);
  }

  getActive(): DiscoverRunSnapshot | undefined {
    if (!this.activeId) return undefined;
    return this.get(this.activeId);
  }

  hasActive(): boolean {
    if (!this.activeId) return false;
    const run = this.runs.get(this.activeId);
    return run?.status === 'running' || run?.status === 'cancelling';
  }

  start(
    type: DiscoverRunType = 'discover',
    options?: { dryRun?: boolean; config?: Record<string, unknown> }
  ): DiscoverRunSnapshot {
    if (this.hasActive()) {
      throw Object.assign(new Error('A discover run is already in progress'), {
        statusCode: 409,
      });
    }
    const id = randomUUID();
    const abort = new AbortController();
    this.abortControllers.set(id, abort);

    const run: DiscoverRunSnapshot = {
      id,
      type,
      status: 'running',
      startedAt: new Date().toISOString(),
      counters: {
        inserted: 0,
        rediscovered: 0,
        filteredOut: 0,
        duplicates: 0,
        pendingInserted: 0,
        needsReview: 0,
        skipped: 0,
        rejected: 0,
        webSearches: 0,
        sourceCalls: 0,
        pageInspections: 0,
        fitEvaluations: 0,
        estimatedCostUsd: 0,
        wouldInsert: 0,
        wouldReview: 0,
        wouldSkip: 0,
      },
      log: [],
      ...(options?.dryRun != null ? { dryRun: options.dryRun } : {}),
      ...(options?.config ? { config: options.config } : {}),
    };
    this.runs.set(id, run);
    this.activeId = id;
    this.logBuffers.set(id, []);
    this.insertDbRow(run);
    this.append(
      id,
      type === 'discover-agent' ? 'Agent discovery started' : 'Discover started'
    );
    return this.get(id)!;
  }

  getAbortSignal(id: string): AbortSignal | undefined {
    return this.abortControllers.get(id)?.signal;
  }

  requestCancel(id: string): DiscoverRunSnapshot | undefined {
    const run = this.runs.get(id);
    if (!run) return undefined;
    if (run.status !== 'running') return this.get(id);
    run.status = 'cancelling';
    this.append(id, 'Cancellation requested');
    this.abortControllers.get(id)?.abort();
    this.persistRunMeta(run);
    return this.get(id);
  }

  append(id: string, line: string): void {
    const run = this.runs.get(id);
    if (!run) return;
    const stamped = line.startsWith('[')
      ? line
      : `[${new Date().toISOString()}] ${line}`;
    run.log.push(stamped);
    if (run.log.length > MAX_LOG) {
      run.log.splice(0, run.log.length - MAX_LOG);
    }

    const buffer = this.logBuffers.get(id);
    if (buffer) {
      buffer.push(stamped);
      if (buffer.length >= LOG_FLUSH_EVERY) {
        this.flushLogBuffer(id);
      }
    }
  }

  bumpInserted(id: string): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.counters.inserted += 1;
  }

  patchCounters(id: string, patch: Partial<DiscoverRunCounters>): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.counters = { ...run.counters, ...patch };
  }

  complete(
    id: string,
    summary: {
      inserted: number;
      rediscovered: number;
      filteredOut: number;
      duplicates: number;
      runStatus: string;
      pendingInserted?: number;
      needsReview?: number;
      skipped?: number;
      rejected?: number;
      webSearches?: number;
      sourceCalls?: number;
      pageInspections?: number;
      fitEvaluations?: number;
      estimatedCostUsd?: number;
      wouldInsert?: number;
      wouldReview?: number;
      wouldSkip?: number;
    }
  ): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.status = 'completed';
    run.finishedAt = new Date().toISOString();
    run.counters = {
      ...run.counters,
      inserted: summary.inserted,
      rediscovered: summary.rediscovered,
      filteredOut: summary.filteredOut,
      duplicates: summary.duplicates,
      ...(summary.pendingInserted != null
        ? { pendingInserted: summary.pendingInserted }
        : {}),
      ...(summary.needsReview != null ? { needsReview: summary.needsReview } : {}),
      ...(summary.skipped != null ? { skipped: summary.skipped } : {}),
      ...(summary.rejected != null ? { rejected: summary.rejected } : {}),
      ...(summary.webSearches != null ? { webSearches: summary.webSearches } : {}),
      ...(summary.sourceCalls != null ? { sourceCalls: summary.sourceCalls } : {}),
      ...(summary.pageInspections != null
        ? { pageInspections: summary.pageInspections }
        : {}),
      ...(summary.fitEvaluations != null
        ? { fitEvaluations: summary.fitEvaluations }
        : {}),
      ...(summary.estimatedCostUsd != null
        ? { estimatedCostUsd: summary.estimatedCostUsd }
        : {}),
      ...(summary.wouldInsert != null ? { wouldInsert: summary.wouldInsert } : {}),
      ...(summary.wouldReview != null ? { wouldReview: summary.wouldReview } : {}),
      ...(summary.wouldSkip != null ? { wouldSkip: summary.wouldSkip } : {}),
    };
    run.resultStatus = summary.runStatus;
    this.append(
      id,
      `Finished (${summary.runStatus}): inserted=${summary.inserted} rediscovered=${summary.rediscovered}`
    );
    this.flushLogBuffer(id);
    this.persistRunMeta(run);
    this.logBuffers.delete(id);
    this.abortControllers.delete(id);
    if (this.activeId === id) this.activeId = undefined;
  }

  fail(id: string, message: string): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.status = 'failed';
    run.finishedAt = new Date().toISOString();
    run.error = message;
    this.append(id, `Failed: ${message}`);
    this.flushLogBuffer(id);
    this.persistRunMeta(run);
    this.logBuffers.delete(id);
    this.abortControllers.delete(id);
    if (this.activeId === id) this.activeId = undefined;
  }

  private insertDbRow(run: DiscoverRunSnapshot): void {
    if (!this.db) return;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO discover_runs (
          id, type, status, started_at, finished_at, dry_run,
          result_status, error, config_json, counters_json, log_text, updated_at
        ) VALUES (?, ?, ?, ?, NULL, ?, NULL, NULL, ?, ?, '', ?)`
      )
      .run(
        run.id,
        run.type,
        run.status,
        run.startedAt,
        run.dryRun ? 1 : 0,
        run.config ? JSON.stringify(run.config) : null,
        JSON.stringify(run.counters),
        now
      );
  }

  private flushLogBuffer(id: string): void {
    if (!this.db) return;
    const buffer = this.logBuffers.get(id);
    if (!buffer || buffer.length === 0) return;
    const chunk = `${buffer.join('\n')}\n`;
    buffer.length = 0;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE discover_runs
         SET log_text = log_text || ?, updated_at = ?
         WHERE id = ?`
      )
      .run(chunk, now, id);
  }

  private persistRunMeta(run: DiscoverRunSnapshot): void {
    if (!this.db) return;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE discover_runs
         SET status = ?,
             finished_at = ?,
             dry_run = ?,
             result_status = ?,
             error = ?,
             config_json = ?,
             counters_json = ?,
             updated_at = ?
         WHERE id = ?`
      )
      .run(
        run.status,
        run.finishedAt ?? null,
        run.dryRun ? 1 : 0,
        run.resultStatus ?? null,
        run.error ?? null,
        run.config ? JSON.stringify(run.config) : null,
        JSON.stringify(run.counters),
        now,
        run.id
      );
  }

  private loadFromDb(id: string): DiscoverRunSnapshot | undefined {
    if (!this.db) return undefined;
    const row = this.db
      .prepare(
        `SELECT id, type, status, started_at, finished_at, dry_run,
                result_status, error, config_json, counters_json, log_text
         FROM discover_runs WHERE id = ?`
      )
      .get(id) as DiscoverRunRow | undefined;
    if (!row) return undefined;

    let counters: DiscoverRunCounters = {
      inserted: 0,
      rediscovered: 0,
      filteredOut: 0,
      duplicates: 0,
    };
    if (row.counters_json) {
      try {
        counters = JSON.parse(row.counters_json) as DiscoverRunCounters;
      } catch {
        /* keep defaults */
      }
    }

    let config: Record<string, unknown> | undefined;
    if (row.config_json) {
      try {
        config = JSON.parse(row.config_json) as Record<string, unknown>;
      } catch {
        config = undefined;
      }
    }

    const log = row.log_text
      ? row.log_text.split('\n').filter((line) => line.length > 0)
      : [];

    return {
      id: row.id,
      type: row.type as DiscoverRunType,
      status: row.status as RunStatus,
      startedAt: row.started_at,
      ...(row.finished_at ? { finishedAt: row.finished_at } : {}),
      counters: { ...counters },
      log,
      ...(row.error ? { error: row.error } : {}),
      ...(row.result_status ? { resultStatus: row.result_status } : {}),
      ...(row.dry_run ? { dryRun: true } : { dryRun: false }),
      ...(config ? { config } : {}),
    };
  }
}
