import { readFileSync, existsSync } from 'node:fs';
import type { ICompanyBoardRegistry } from '../application/ports/ICompanyBoardRegistry.js';
import type { AtsType, CompanyBoard } from '../domain/types/CompanyBoard.js';
import { fetchDiscoveryJson, HttpError } from './http/discoveryFetch.js';
import { sleep } from '../../../platform/util/sleep.js';

interface SeedBoard {
  atsType: AtsType;
  boardIdentifier: string;
  employerName: string;
  active?: boolean;
  lastValidatedAt?: string;
  host?: string;
  careerSite?: string;
}

function probeUrl(board: CompanyBoard): string | null {
  switch (board.atsType) {
    case 'greenhouse':
      return `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.boardIdentifier)}/jobs`;
    case 'lever':
      return `https://api.lever.co/v0/postings/${encodeURIComponent(board.boardIdentifier)}?mode=json`;
    case 'ashby':
      return `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board.boardIdentifier)}`;
    case 'smartrecruiters':
      return `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board.boardIdentifier)}/postings`;
    case 'recruitee':
      return `https://${encodeURIComponent(board.boardIdentifier)}.recruitee.com/api/offers/`;
    case 'rippling':
      return `https://ats.rippling.com/api/v2/board/${encodeURIComponent(board.boardIdentifier)}/jobs`;
    case 'workday':
      // Workday CXS search requires POST; skip GET probe.
      return null;
    default:
      return null;
  }
}

export class JsonCompanyBoardRegistry implements ICompanyBoardRegistry {
  private readonly boards: CompanyBoard[];

  constructor(seedPath: string) {
    if (!existsSync(seedPath)) {
      this.boards = [];
      return;
    }
    const raw = JSON.parse(readFileSync(seedPath, 'utf8')) as SeedBoard[];
    this.boards = raw.map((row) => ({
      atsType: row.atsType,
      boardIdentifier: row.boardIdentifier,
      employerName: row.employerName,
      active: row.active !== false,
      ...(row.lastValidatedAt ? { lastValidatedAt: row.lastValidatedAt } : {}),
      ...(row.host ? { host: row.host } : {}),
      ...(row.careerSite ? { careerSite: row.careerSite } : {}),
    }));
  }

  listAll(): CompanyBoard[] {
    return [...this.boards];
  }

  listByAts(ats: AtsType): CompanyBoard[] {
    return this.boards.filter((b) => b.atsType === ats);
  }

  listActiveByAts(ats: AtsType): CompanyBoard[] {
    return this.boards.filter((b) => b.atsType === ats && b.active);
  }

  markInactive(ats: AtsType, boardIdentifier: string): void {
    const board = this.boards.find(
      (b) => b.atsType === ats && b.boardIdentifier === boardIdentifier
    );
    if (board) board.active = false;
  }

  markValidated(ats: AtsType, boardIdentifier: string, at: Date = new Date()): void {
    const board = this.boards.find(
      (b) => b.atsType === ats && b.boardIdentifier === boardIdentifier
    );
    if (board) {
      board.active = true;
      board.lastValidatedAt = at.toISOString();
    }
  }

  /** Lightweight GET validation; marks 404 boards inactive. */
  async validateAll(options: {
    signal?: AbortSignal;
    timeoutMs?: number;
    delayMs?: number;
  } = {}): Promise<{ checked: number; inactivated: number }> {
    let checked = 0;
    let inactivated = 0;
    const delayMs = options.delayMs ?? 250;

    for (const board of this.boards) {
      if (options.signal?.aborted) break;
      const url = probeUrl(board);
      if (!url) continue;
      checked += 1;
      try {
        await fetchDiscoveryJson(url, {
          signal: options.signal,
          timeoutMs: options.timeoutMs ?? 15_000,
          retries: 1,
        });
        this.markValidated(board.atsType, board.boardIdentifier);
      } catch (error) {
        if (error instanceof HttpError && error.status === 404) {
          this.markInactive(board.atsType, board.boardIdentifier);
          inactivated += 1;
        }
      }
      if (delayMs > 0) await sleep(delayMs);
    }

    return { checked, inactivated };
  }
}
