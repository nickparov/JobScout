import { randomUUID } from 'node:crypto';
import type { Sequelize } from 'sequelize';
import { DiscoverRunModel } from '../persistence/DiscoverRunModel.js';

export type RunStatus = 'running' | 'cancelling' | 'completed' | 'failed';

export type DiscoverRunType = 'discover';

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

export class DiscoverRunRegistry {
  private activeId: string | undefined;
  private readonly runs = new Map<string, DiscoverRunSnapshot>();
  private readonly abortControllers = new Map<string, AbortController>();
  private readonly logBuffers = new Map<string, string[]>();

  constructor(private readonly sequelize: Sequelize | null = null) {}

  async get(id: string): Promise<DiscoverRunSnapshot | undefined> {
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

  async getActive(): Promise<DiscoverRunSnapshot | undefined> {
    if (!this.activeId) return undefined;
    return this.get(this.activeId);
  }

  hasActive(): boolean {
    if (!this.activeId) return false;
    const run = this.runs.get(this.activeId);
    return run?.status === 'running' || run?.status === 'cancelling';
  }

  async start(
    type: DiscoverRunType = 'discover',
    options?: { dryRun?: boolean; config?: Record<string, unknown> }
  ): Promise<DiscoverRunSnapshot> {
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
    await this.insertDbRow(run);
    await this.append(id, 'Discover started');
    return (await this.get(id))!;
  }

  getAbortSignal(id: string): AbortSignal | undefined {
    return this.abortControllers.get(id)?.signal;
  }

  async requestCancel(id: string): Promise<DiscoverRunSnapshot | undefined> {
    const run = this.runs.get(id);
    if (!run) return undefined;
    if (run.status !== 'running') return this.get(id);
    run.status = 'cancelling';
    await this.append(id, 'Cancellation requested');
    this.abortControllers.get(id)?.abort();
    await this.persistRunMeta(run);
    return this.get(id);
  }

  async append(id: string, line: string): Promise<void> {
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
        await this.flushLogBuffer(id);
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

  async complete(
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
  ): Promise<void> {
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
    await this.append(
      id,
      `Finished (${summary.runStatus}): inserted=${summary.inserted} rediscovered=${summary.rediscovered}`
    );
    await this.flushLogBuffer(id);
    await this.persistRunMeta(run);
    this.logBuffers.delete(id);
    this.abortControllers.delete(id);
    if (this.activeId === id) this.activeId = undefined;
  }

  async fail(id: string, message: string): Promise<void> {
    const run = this.runs.get(id);
    if (!run) return;
    run.status = 'failed';
    run.finishedAt = new Date().toISOString();
    run.error = message;
    await this.append(id, `Failed: ${message}`);
    await this.flushLogBuffer(id);
    await this.persistRunMeta(run);
    this.logBuffers.delete(id);
    this.abortControllers.delete(id);
    if (this.activeId === id) this.activeId = undefined;
  }

  private async insertDbRow(run: DiscoverRunSnapshot): Promise<void> {
    if (!this.sequelize) return;
    const now = new Date().toISOString();
    await DiscoverRunModel.create({
      id: run.id,
      type: run.type,
      status: run.status,
      started_at: run.startedAt,
      finished_at: null,
      dry_run: run.dryRun ? 1 : 0,
      result_status: null,
      error: null,
      config_json: run.config ? JSON.stringify(run.config) : null,
      counters_json: JSON.stringify(run.counters),
      log_text: '',
      updated_at: now,
    });
  }

  private async flushLogBuffer(id: string): Promise<void> {
    if (!this.sequelize) return;
    const buffer = this.logBuffers.get(id);
    if (!buffer || buffer.length === 0) return;
    const chunk = `${buffer.join('\n')}\n`;
    buffer.length = 0;
    const now = new Date().toISOString();
    await this.sequelize.query(
      `UPDATE discover_runs
       SET log_text = log_text || ?, updated_at = ?
       WHERE id = ?`,
      { replacements: [chunk, now, id] }
    );
  }

  private async persistRunMeta(run: DiscoverRunSnapshot): Promise<void> {
    if (!this.sequelize) return;
    const now = new Date().toISOString();
    await DiscoverRunModel.update(
      {
        status: run.status,
        finished_at: run.finishedAt ?? null,
        dry_run: run.dryRun ? 1 : 0,
        result_status: run.resultStatus ?? null,
        error: run.error ?? null,
        config_json: run.config ? JSON.stringify(run.config) : null,
        counters_json: JSON.stringify(run.counters),
        updated_at: now,
      },
      { where: { id: run.id } }
    );
  }

  private async loadFromDb(
    id: string
  ): Promise<DiscoverRunSnapshot | undefined> {
    if (!this.sequelize) return undefined;
    const row = await DiscoverRunModel.findByPk(id);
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
