import { randomUUID } from 'node:crypto';

export type RunStatus = 'running' | 'completed' | 'failed';

export interface DiscoverRunSnapshot {
  id: string;
  type: 'discover';
  status: RunStatus;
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

const MAX_LOG = 200;

export class DiscoverRunRegistry {
  private activeId: string | undefined;
  private readonly runs = new Map<string, DiscoverRunSnapshot>();

  get(id: string): DiscoverRunSnapshot | undefined {
    const run = this.runs.get(id);
    if (!run) return undefined;
    return {
      ...run,
      counters: { ...run.counters },
      log: [...run.log],
    };
  }

  hasActive(): boolean {
    if (!this.activeId) return false;
    const run = this.runs.get(this.activeId);
    return run?.status === 'running';
  }

  start(): DiscoverRunSnapshot {
    if (this.hasActive()) {
      throw Object.assign(new Error('A discover run is already in progress'), {
        statusCode: 409,
      });
    }
    const id = randomUUID();
    const run: DiscoverRunSnapshot = {
      id,
      type: 'discover',
      status: 'running',
      startedAt: new Date().toISOString(),
      counters: {
        inserted: 0,
        rediscovered: 0,
        filteredOut: 0,
        duplicates: 0,
      },
      log: [],
    };
    this.runs.set(id, run);
    this.activeId = id;
    this.append(id, 'Discover started');
    return this.get(id)!;
  }

  append(id: string, line: string): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.log.push(`[${new Date().toISOString()}] ${line}`);
    if (run.log.length > MAX_LOG) {
      run.log.splice(0, run.log.length - MAX_LOG);
    }
  }

  bumpInserted(id: string): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.counters.inserted += 1;
  }

  complete(
    id: string,
    summary: {
      inserted: number;
      rediscovered: number;
      filteredOut: number;
      duplicates: number;
      runStatus: string;
    }
  ): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.status = 'completed';
    run.finishedAt = new Date().toISOString();
    run.counters = {
      inserted: summary.inserted,
      rediscovered: summary.rediscovered,
      filteredOut: summary.filteredOut,
      duplicates: summary.duplicates,
    };
    run.resultStatus = summary.runStatus;
    this.append(
      id,
      `Finished (${summary.runStatus}): inserted=${summary.inserted} rediscovered=${summary.rediscovered}`
    );
    if (this.activeId === id) this.activeId = undefined;
  }

  fail(id: string, message: string): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.status = 'failed';
    run.finishedAt = new Date().toISOString();
    run.error = message;
    this.append(id, `Failed: ${message}`);
    if (this.activeId === id) this.activeId = undefined;
  }
}
