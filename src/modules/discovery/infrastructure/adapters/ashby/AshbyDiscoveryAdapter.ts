import type { IJobDiscoveryAdapter } from '../../../application/ports/IJobDiscoveryAdapter.js';
import type { ICompanyBoardRegistry } from '../../../application/ports/ICompanyBoardRegistry.js';
import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import type { JobSearchCriteria } from '../../../domain/types/JobSearchCriteria.js';
import { fetchDiscoveryJson, HttpError } from '../../http/discoveryFetch.js';
import {
  logBoardFetch,
  sleepWithLog,
} from '../../utils/discoveryProgress.js';
import { isCancelError, isSkippableUnitError, logSkippedUnit } from '../../utils/adapterErrors.js';
import { sortByPostedAtDesc } from '../../utils/sortJobs.js';
import { mapAshbyJob, type AshbyJobDto } from './AshbyMapper.js';

interface AshbyBoardResponse {
  jobs?: AshbyJobDto[];
}

export class AshbyDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.ASHBY;

  constructor(
    private readonly registry: ICompanyBoardRegistry,
    private readonly options: { timeoutMs?: number; boardDelayMs?: number } = {}
  ) {}

  async *discover(
    _criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const boards = this.registry.listActiveByAts('ashby');
    const delayMs = this.options.boardDelayMs ?? 200;

    for (const board of boards) {
      if (signal?.aborted) return;
      const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board.boardIdentifier)}`;
      try {
        const payload = await fetchDiscoveryJson<AshbyBoardResponse>(url, {
          signal,
          timeoutMs: this.options.timeoutMs,
          retries: 2,
        });
        this.registry.markValidated('ashby', board.boardIdentifier);
        const mapped = sortByPostedAtDesc(
          (payload.jobs ?? []).map((job) => mapAshbyJob(job, board.employerName))
        );
        logBoardFetch(this.source, board.boardIdentifier, mapped.length);
        for (const job of mapped) {
          yield job;
        }
      } catch (error) {
        if (isCancelError(error, signal)) throw error;
        if (error instanceof HttpError && error.status === 404) {
          this.registry.markInactive('ashby', board.boardIdentifier);
          continue;
        }
        if (isSkippableUnitError(error)) {
          logSkippedUnit(this.source, board.boardIdentifier, error);
          continue;
        }
        throw error;
      }
      if (delayMs > 0) {
        await sleepWithLog(delayMs, signal, {
          source: this.source,
          unit: board.boardIdentifier,
        });
      }
    }
  }
}
