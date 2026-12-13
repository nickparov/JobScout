import { randomUUID } from 'node:crypto';
import { QueryTypes, type Sequelize } from 'sequelize';
import { DiscoverRunJobModel } from '../persistence/DiscoverRunJobModel.js';
import { DiscoverRunModel } from '../persistence/DiscoverRunModel.js';

export type RunStatus = 'running' | 'cancelling' | 'completed' | 'failed';

export type DiscoverRunType = 'discover';

export type DiscoverLogLevel = 'info' | 'warn' | 'error';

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
  status: RunStatus;
  startedAt: string;
  finishedAt?: string;
  counters: Pick<
    DiscoverRunCounters,
    'inserted' | 'rediscovered' | 'filteredOut' | 'duplicates'
  >;
  error?: string;
  resultStatus?: string;
}

export interface DiscoverRunSnapshot {
  id: string;
  type: DiscoverRunType;
  status: RunStatus;
  startedAt: string;
  finishedAt?: string;
  counters: DiscoverRunCounters;
  log: string[];
  events: DiscoverRunLogEvent[];
  error?: string;
  resultStatus?: string;
  dryRun?: boolean | undefined;
  config?: Record<string, unknown> | undefined;
}

/** Job rows newly inserted during a discover run (for Ops detail). */
export interface DiscoverRunInsertedJob {
  id: string;
  title: string;
  company: string;
  status: string;
  location?: string;
  applicationUrl?: string;
  insertedAt: string;
}

const MAX_LOG = 200;
const LOG_FLUSH_EVERY = 100;

const LEVEL_TOKEN: Record<DiscoverLogLevel, string> = {
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR',
};

/** Parse `[iso] LEVEL message` (new) or legacy `[iso] message` / bare lines. */
export function parseDiscoverLogLine(
  runId: string,
  line: string,
  index: number
): DiscoverRunLogEvent {
  const stamped = /^\[([^\]]+)\]\s+(.*)$/.exec(line);
  if (!stamped) {
    return {
      id: `${runId}:${index}`,
      seq: index + 1,
      createdAt: new Date(0).toISOString(),
      level: 'info',
      message: line,
    };
  }
  const createdAt = stamped[1] as string;
  const rest = stamped[2] as string;
  const leveled = /^(INFO|WARN|ERROR)\s+(.*)$/.exec(rest);
  if (leveled) {
    const token = leveled[1] as string;
    const level: DiscoverLogLevel =
      token === 'ERROR' ? 'error' : token === 'WARN' ? 'warn' : 'info';
    return {
      id: `${runId}:${index}`,
      seq: index + 1,
      createdAt,
      level,
      message: leveled[2] as string,
    };
  }
  return {
    id: `${runId}:${index}`,
    seq: index + 1,
    createdAt,
    level: 'info',
    message: rest,
  };
}

function eventsFromLog(runId: string, log: string[]): DiscoverRunLogEvent[] {
  return log.map((line, index) => parseDiscoverLogLine(runId, line, index));
}

function coreCounters(
  counters: DiscoverRunCounters
): DiscoverRunSummary['counters'] {
  return {
    inserted: counters.inserted,
    rediscovered: counters.rediscovered,
    filteredOut: counters.filteredOut,
    duplicates: counters.duplicates,
  };
}

export class DiscoverRunRegistry {
  private activeId: string | undefined;
  private readonly runs = new Map<string, DiscoverRunSnapshot>();
  private readonly abortControllers = new Map<string, AbortController>();
  private readonly logBuffers = new Map<string, string[]>();
  private readonly insertedJobIds = new Map<string, string[]>();

  constructor(private readonly sequelize: Sequelize | null = null) {}

  async get(id: string): Promise<DiscoverRunSnapshot | undefined> {
    const run = this.runs.get(id);
    if (run) {
      return this.cloneSnapshot(run);
    }
    return this.loadFromDb(id);
  }

  async getActive(): Promise<DiscoverRunSnapshot | undefined> {
    if (!this.activeId) return undefined;
    return this.get(this.activeId);
  }

  async list(limit = 50): Promise<DiscoverRunSummary[]> {
    const capped = Math.max(1, Math.min(limit, 200));
    const byId = new Map<string, DiscoverRunSummary>();

    if (this.sequelize) {
      const rows = await DiscoverRunModel.findAll({
        order: [['started_at', 'DESC']],
        limit: capped,
      });
      for (const row of rows) {
        byId.set(row.id, this.summaryFromRow(row));
      }
    }

    for (const run of this.runs.values()) {
      byId.set(run.id, this.summaryFromSnapshot(run));
    }

    return [...byId.values()]
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, capped);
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
      events: [],
      ...(options?.dryRun != null ? { dryRun: options.dryRun } : {}),
      ...(options?.config ? { config: options.config } : {}),
    };
    this.runs.set(id, run);
    this.activeId = id;
    this.logBuffers.set(id, []);
    await this.insertDbRow(run);
    await this.append(id, 'Discover started', 'info');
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
    await this.append(id, 'Cancellation requested', 'warn');
    this.abortControllers.get(id)?.abort();
    await this.persistRunMeta(run);
    return this.get(id);
  }

  async append(
    id: string,
    line: string,
    level: DiscoverLogLevel = 'info'
  ): Promise<void> {
    const run = this.runs.get(id);
    if (!run) return;
    const stamped = this.formatLogLine(line, level);
    run.log.push(stamped);
    if (run.log.length > MAX_LOG) {
      run.log.splice(0, run.log.length - MAX_LOG);
    }
    run.events = eventsFromLog(id, run.log);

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

  /** Record a newly inserted job id for this run (memory + DB). */
  async recordInsertedJob(runId: string, jobId: string): Promise<void> {
    if (jobId.startsWith('dry:')) return;
    const existing = this.insertedJobIds.get(runId) ?? [];
    if (!existing.includes(jobId)) {
      existing.push(jobId);
      this.insertedJobIds.set(runId, existing);
    }
    if (!this.sequelize) return;
    const insertedAt = new Date().toISOString();
    try {
      await DiscoverRunJobModel.findOrCreate({
        where: { run_id: runId, job_id: jobId },
        defaults: {
          run_id: runId,
          job_id: jobId,
          inserted_at: insertedAt,
        },
      });
    } catch {
      /* ignore duplicate races */
    }
  }

  async listInsertedJobs(runId: string): Promise<DiscoverRunInsertedJob[]> {
    if (!this.sequelize) {
      return [];
    }
    type Row = {
      id: string;
      title: string;
      company: string;
      status: string;
      location: string | null;
      application_url: string | null;
      inserted_at: string;
    };
    const rows = await this.sequelize.query<Row>(
      `SELECT j.id, j.title, j.company, j.status, j.location, j.application_url,
              drj.inserted_at
       FROM discover_run_jobs drj
       INNER JOIN jobs j ON j.id = drj.job_id
       WHERE drj.run_id = ?
       ORDER BY drj.inserted_at ASC`,
      { replacements: [runId], type: QueryTypes.SELECT }
    );
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      company: row.company,
      status: row.status,
      insertedAt: row.inserted_at,
      ...(row.location ? { location: row.location } : {}),
      ...(row.application_url ? { applicationUrl: row.application_url } : {}),
    }));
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
      `Finished (${summary.runStatus}): inserted=${summary.inserted} rediscovered=${summary.rediscovered}`,
      'info'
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
    await this.append(id, `Failed: ${message}`, 'error');
    await this.flushLogBuffer(id);
    await this.persistRunMeta(run);
    this.logBuffers.delete(id);
    this.abortControllers.delete(id);
    if (this.activeId === id) this.activeId = undefined;
  }

  private formatLogLine(line: string, level: DiscoverLogLevel): string {
    const token = LEVEL_TOKEN[level];
    if (line.startsWith('[')) {
      // Already stamped — insert LEVEL after the timestamp bracket if missing.
      const stamped = /^\[([^\]]+)\]\s+(.*)$/.exec(line);
      if (stamped && !/^(INFO|WARN|ERROR)\s+/.test(stamped[2] as string)) {
        return `[${stamped[1]}] ${token} ${stamped[2]}`;
      }
      return line;
    }
    return `[${new Date().toISOString()}] ${token} ${line}`;
  }

  private cloneSnapshot(run: DiscoverRunSnapshot): DiscoverRunSnapshot {
    return {
      ...run,
      counters: { ...run.counters },
      log: [...run.log],
      events: run.events.map((event) => ({ ...event })),
      ...(run.config ? { config: { ...run.config } } : {}),
    };
  }

  private summaryFromSnapshot(run: DiscoverRunSnapshot): DiscoverRunSummary {
    return {
      id: run.id,
      type: run.type,
      status: run.status,
      startedAt: run.startedAt,
      ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
      counters: coreCounters(run.counters),
      ...(run.error ? { error: run.error } : {}),
      ...(run.resultStatus ? { resultStatus: run.resultStatus } : {}),
    };
  }

  private summaryFromRow(row: DiscoverRunModel): DiscoverRunSummary {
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
    return {
      id: row.id,
      type: row.type as DiscoverRunType,
      status: row.status as RunStatus,
      startedAt: row.started_at,
      ...(row.finished_at ? { finishedAt: row.finished_at } : {}),
      counters: coreCounters(counters),
      ...(row.error ? { error: row.error } : {}),
      ...(row.result_status ? { resultStatus: row.result_status } : {}),
    };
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
      events: eventsFromLog(row.id, log),
      ...(row.error ? { error: row.error } : {}),
      ...(row.result_status ? { resultStatus: row.result_status } : {}),
      ...(row.dry_run ? { dryRun: true } : { dryRun: false }),
      ...(config ? { config } : {}),
    };
  }
}
