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
import {
  mapSmartRecruitersPosting,
  type SmartRecruitersPostingDto,
} from './SmartRecruitersMapper.js';

interface SmartRecruitersResponse {
  content?: SmartRecruitersPostingDto[];
  totalFound?: number;
  offset?: number;
  limit?: number;
}

export class SmartRecruitersDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.SMARTRECRUITERS;

  constructor(
    private readonly registry: ICompanyBoardRegistry,
    private readonly options: { timeoutMs?: number; boardDelayMs?: number } = {}
  ) {}

  async *discover(
    criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const boards = this.registry.listActiveByAts('smartrecruiters');
    const delayMs = this.options.boardDelayMs ?? 400;
    const maxPages = criteria.maxPagesPerQuery ?? 20;

    for (const board of boards) {
      if (signal?.aborted) return;
      for (let page = 0; page < maxPages; page += 1) {
        if (signal?.aborted) return;
        const offset = page * 100;
        const url =
          `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board.boardIdentifier)}/postings` +
          `?limit=100&offset=${offset}`;
        try {
          const payload = await fetchDiscoveryJson<SmartRecruitersResponse>(url, {
            signal,
            timeoutMs: this.options.timeoutMs,
            retries: 2,
          });
          this.registry.markValidated('smartrecruiters', board.boardIdentifier);
          const rows = payload.content ?? [];
          if (rows.length === 0) break;

          const mapped = sortByPostedAtDesc(
            rows
              .map((row) =>
                mapSmartRecruitersPosting(row, board.employerName, board.boardIdentifier)
              )
              .filter((job): job is DiscoveredJob => Boolean(job))
          );
          logBoardFetch(this.source, `${board.boardIdentifier}@${offset}`, mapped.length);
          for (const job of mapped) {
            yield job;
          }

          if (rows.length < 100) break;
          if ((payload.totalFound ?? 0) <= offset + rows.length) break;
        } catch (error) {
          if (isCancelError(error, signal)) throw error;
          if (error instanceof HttpError && error.status === 404) {
            this.registry.markInactive('smartrecruiters', board.boardIdentifier);
            break;
          }
          if (isSkippableUnitError(error)) {
            logSkippedUnit(this.source, `${board.boardIdentifier}@${offset}`, error);
            break;
          }
          throw error;
        }
        if (delayMs > 0) {
          await sleepWithLog(delayMs, signal, {
            source: this.source,
            unit: `${board.boardIdentifier}@${offset}`,
          });
        }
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
