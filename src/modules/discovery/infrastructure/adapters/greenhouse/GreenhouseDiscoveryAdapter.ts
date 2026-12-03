import type { IJobDiscoveryAdapter } from '../../../application/ports/IJobDiscoveryAdapter.js';
import type { ICompanyBoardRegistry } from '../../../application/ports/ICompanyBoardRegistry.js';
import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import type { JobSearchCriteria } from '../../../domain/types/JobSearchCriteria.js';
import { fetchDiscoveryJson, HttpError } from '../../http/discoveryFetch.js';
import { sleep } from '../../../../../platform/util/sleep.js';
import { isCancelError, isSkippableUnitError, logSkippedUnit } from '../../utils/adapterErrors.js';
import { sortByPostedAtDesc } from '../../utils/sortJobs.js';
import { mapGreenhouseJob, type GreenhouseJobDto } from './GreenhouseMapper.js';

interface GreenhouseJobsResponse {
  jobs?: GreenhouseJobDto[];
}

export class GreenhouseDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.GREENHOUSE;

  constructor(
    private readonly registry: ICompanyBoardRegistry,
    private readonly options: { timeoutMs?: number; boardDelayMs?: number } = {}
  ) {}

  async *discover(
    _criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const boards = this.registry.listActiveByAts('greenhouse');
    const delayMs = this.options.boardDelayMs ?? 200;

    for (const board of boards) {
      if (signal?.aborted) return;
      const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.boardIdentifier)}/jobs`;
      try {
        const payload = await fetchDiscoveryJson<GreenhouseJobsResponse>(url, {
          signal,
          timeoutMs: this.options.timeoutMs,
          retries: 2,
        });
        this.registry.markValidated('greenhouse', board.boardIdentifier);
        const mapped = sortByPostedAtDesc(
          (payload.jobs ?? []).map((job) => mapGreenhouseJob(job, board.employerName))
        );
        for (const job of mapped) {
          yield job;
        }
      } catch (error) {
        if (isCancelError(error, signal)) throw error;
        if (error instanceof HttpError && error.status === 404) {
          this.registry.markInactive('greenhouse', board.boardIdentifier);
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
