import type { IJobDiscoveryAdapter } from '../../../application/ports/IJobDiscoveryAdapter.js';
import type { ICompanyBoardRegistry } from '../../../application/ports/ICompanyBoardRegistry.js';
import type { DiscoveredJob } from '../../../domain/entities/Job.js';
import { JobSource } from '../../../domain/enums/JobSource.js';
import type { JobSearchCriteria } from '../../../domain/types/JobSearchCriteria.js';
import { fetchJson, HttpError } from '../../http/fetchJson.js';
import { sleep } from '../../util/sleep.js';
import { isCancelError, isSkippableUnitError, logSkippedUnit } from '../adapterErrors.js';
import { sortByPostedAtDesc } from '../sortJobs.js';
import { mapLeverPosting, type LeverPostingDto } from './LeverMapper.js';

export class LeverDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.LEVER;

  constructor(
    private readonly registry: ICompanyBoardRegistry,
    private readonly options: { timeoutMs?: number; boardDelayMs?: number } = {}
  ) {}

  async *discover(
    _criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const boards = this.registry.listActiveByAts('lever');
    const delayMs = this.options.boardDelayMs ?? 1_100;

    for (const board of boards) {
      if (signal?.aborted) return;
      const url = `https://api.lever.co/v0/postings/${encodeURIComponent(board.boardIdentifier)}?mode=json`;
      try {
        const payload = await fetchJson<LeverPostingDto[]>(url, {
          signal,
          timeoutMs: this.options.timeoutMs,
          retries: 2,
        });
        this.registry.markValidated('lever', board.boardIdentifier);
        const mapped = sortByPostedAtDesc(
          payload.map((job) => mapLeverPosting(job, board.employerName))
        );
        for (const job of mapped) {
          yield job;
        }
      } catch (error) {
        if (isCancelError(error, signal)) throw error;
        if (error instanceof HttpError && (error.status === 404 || error.status === 403)) {
          this.registry.markInactive('lever', board.boardIdentifier);
          continue;
        }
        if (isSkippableUnitError(error)) {
          logSkippedUnit(this.source, board.boardIdentifier, error);
          continue;
        }
        throw error;
      }
      if (delayMs > 0) await sleep(delayMs, signal);
    }
  }
}
