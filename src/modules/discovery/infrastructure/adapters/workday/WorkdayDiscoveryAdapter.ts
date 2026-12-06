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
  mapWorkdayJob,
  type WorkdayJobDetailInfo,
  type WorkdayJobPostingDto,
} from './WorkdayMapper.js';

interface WorkdaySearchResponse {
  total?: number;
  jobPostings?: WorkdayJobPostingDto[];
}

interface WorkdayDetailResponse {
  jobPostingInfo?: WorkdayJobDetailInfo;
}

const PAGE_SIZE = 20;

export class WorkdayDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.WORKDAY;

  constructor(
    private readonly registry: ICompanyBoardRegistry,
    private readonly options: {
      timeoutMs?: number;
      boardDelayMs?: number;
      maxPagesPerBoard?: number;
      enrichDetails?: boolean;
    } = {}
  ) {}

  async *discover(
    criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const boards = this.registry.listActiveByAts('workday');
    const delayMs = this.options.boardDelayMs ?? 300;
    const maxPages = Math.min(
      this.options.maxPagesPerBoard ?? criteria.maxPagesPerQuery ?? 5,
      10
    );
    // Detail fetch supplies absolute externalUrl; keep on by default for URL quality.
    const enrichDetails = this.options.enrichDetails !== false;
    const searchText = criteria.keywords[0] ?? 'software engineer';
    const seen = new Set<string>();

    for (const board of boards) {
      if (signal?.aborted) return;
      const host = board.host;
      const careerSite = board.careerSite;
      if (!host || !careerSite) {
        logSkippedUnit(
          this.source,
          board.boardIdentifier,
          new Error('Workday board missing host/careerSite')
        );
        continue;
      }

      const tenant = board.boardIdentifier;
      const collected: DiscoveredJob[] = [];

      try {
        for (let page = 0; page < maxPages; page += 1) {
          if (signal?.aborted) return;
          const offset = page * PAGE_SIZE;
          const url = `https://${host}/wday/cxs/${encodeURIComponent(tenant)}/${encodeURIComponent(careerSite)}/jobs`;
          const payload = await fetchDiscoveryJson<WorkdaySearchResponse>(url, {
            method: 'POST',
            body: JSON.stringify({
              appliedFacets: {},
              limit: PAGE_SIZE,
              offset,
              searchText,
            }),
            signal,
            timeoutMs: this.options.timeoutMs,
            retries: 2,
          });

          const postings = payload.jobPostings ?? [];
          if (postings.length === 0) break;

          this.registry.markValidated('workday', tenant);

          for (const dto of postings) {
            let detail: WorkdayJobDetailInfo | undefined;
            if (enrichDetails && dto.externalPath) {
              try {
                const detailUrl =
                  `https://${host}/wday/cxs/${encodeURIComponent(tenant)}/` +
                  `${encodeURIComponent(careerSite)}${dto.externalPath}`;
                const detailPayload = await fetchDiscoveryJson<WorkdayDetailResponse>(detailUrl, {
                  signal,
                  timeoutMs: this.options.timeoutMs,
                  retries: 1,
                });
                detail = detailPayload.jobPostingInfo;
              } catch (error) {
                if (isCancelError(error, signal)) throw error;
                // Keep summary mapping without detail.
              }
            }

            const mapped = mapWorkdayJob({
              dto,
              employerName: board.employerName,
              tenant,
              host,
              careerSite,
              detail,
            });
            if (!mapped?.externalId || seen.has(mapped.externalId)) continue;
            seen.add(mapped.externalId);
            collected.push(mapped);
          }

          if (postings.length < PAGE_SIZE) break;
          if (delayMs > 0) {
            await sleepWithLog(delayMs, signal, {
              source: this.source,
              unit: `${tenant}@page${page}`,
            });
          }
        }
      } catch (error) {
        if (isCancelError(error, signal)) throw error;
        if (error instanceof HttpError && error.status === 404) {
          this.registry.markInactive('workday', tenant);
          continue;
        }
        if (isSkippableUnitError(error)) {
          logSkippedUnit(this.source, tenant, error);
          continue;
        }
        throw error;
      }

      logBoardFetch(this.source, tenant, collected.length);
      for (const job of sortByPostedAtDesc(collected)) {
        yield job;
      }

      if (delayMs > 0) {
        await sleepWithLog(delayMs, signal, {
          source: this.source,
          unit: tenant,
        });
      }
    }
  }
}
