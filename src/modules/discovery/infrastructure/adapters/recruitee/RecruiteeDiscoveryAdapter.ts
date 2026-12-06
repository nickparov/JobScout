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
import { mapRecruiteeOffer, type RecruiteeOfferDto } from './RecruiteeMapper.js';

interface RecruiteeOffersResponse {
  offers?: RecruiteeOfferDto[];
}

export class RecruiteeDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.RECRUITEE;

  constructor(
    private readonly registry: ICompanyBoardRegistry,
    private readonly options: { timeoutMs?: number; boardDelayMs?: number } = {}
  ) {}

  async *discover(
    _criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const boards = this.registry.listActiveByAts('recruitee');
    const delayMs = this.options.boardDelayMs ?? 300;

    for (const board of boards) {
      if (signal?.aborted) return;
      const url = `https://${encodeURIComponent(board.boardIdentifier)}.recruitee.com/api/offers/`;
      try {
        const payload = await fetchDiscoveryJson<RecruiteeOffersResponse>(url, {
          signal,
          timeoutMs: this.options.timeoutMs,
          retries: 2,
        });
        this.registry.markValidated('recruitee', board.boardIdentifier);
        const mapped = sortByPostedAtDesc(
          (payload.offers ?? [])
            .filter((offer) => !offer.status || offer.status === 'published')
            .map((offer) => mapRecruiteeOffer(offer, board.employerName, board.boardIdentifier))
            .filter((job): job is DiscoveredJob => Boolean(job))
        );
        logBoardFetch(this.source, board.boardIdentifier, mapped.length);
        for (const job of mapped) {
          yield job;
        }
      } catch (error) {
        if (isCancelError(error, signal)) throw error;
        if (
          error instanceof HttpError &&
          (error.status === 404 || error.status === 403)
        ) {
          this.registry.markInactive('recruitee', board.boardIdentifier);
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
