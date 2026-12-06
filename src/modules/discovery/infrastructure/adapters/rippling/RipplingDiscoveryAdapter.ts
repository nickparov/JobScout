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
import { mapRipplingJob, type RipplingJobDto } from './RipplingMapper.js';

interface RipplingBoardResponse {
  items?: RipplingJobDto[];
  page?: number;
  pageSize?: number;
  totalItems?: number;
  totalPages?: number;
}

export class RipplingDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.RIPPLING;

  constructor(
    private readonly registry: ICompanyBoardRegistry,
    private readonly options: { timeoutMs?: number; boardDelayMs?: number } = {}
  ) {}

  async *discover(
    _criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const boards = this.registry.listActiveByAts('rippling');
    const delayMs = this.options.boardDelayMs ?? 250;
    const seen = new Set<string>();

    for (const board of boards) {
      if (signal?.aborted) return;
      const collected: DiscoveredJob[] = [];
      let page = 1;
      let totalPages = 1;

      try {
        while (page <= totalPages && page <= 20) {
          if (signal?.aborted) return;
          const url =
            `https://ats.rippling.com/api/v2/board/${encodeURIComponent(board.boardIdentifier)}/jobs` +
            `?page=${page}`;
          const payload = await fetchDiscoveryJson<RipplingBoardResponse>(url, {
            signal,
            timeoutMs: this.options.timeoutMs,
            retries: 2,
          });

          this.registry.markValidated('rippling', board.boardIdentifier);
          totalPages = Math.max(1, payload.totalPages ?? 1);
          const items = payload.items ?? [];
          if (items.length === 0) break;

          for (const row of items) {
            const mapped = mapRipplingJob(row, board.employerName);
            if (!mapped?.externalId || seen.has(mapped.externalId)) continue;
            seen.add(mapped.externalId);
            collected.push(mapped);
          }

          page += 1;
          if (delayMs > 0) {
            await sleepWithLog(delayMs, signal, {
              source: this.source,
              unit: `${board.boardIdentifier}@page${page}`,
            });
          }
        }
      } catch (error) {
        if (isCancelError(error, signal)) throw error;
        if (error instanceof HttpError && error.status === 404) {
          this.registry.markInactive('rippling', board.boardIdentifier);
          continue;
        }
        if (isSkippableUnitError(error)) {
          logSkippedUnit(this.source, board.boardIdentifier, error);
          continue;
        }
        throw error;
      }

      logBoardFetch(this.source, board.boardIdentifier, collected.length);
      for (const job of sortByPostedAtDesc(collected)) {
        yield job;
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
