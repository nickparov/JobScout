import type { IJobDiscoveryAdapter } from '../../../application/ports/IJobDiscoveryAdapter.js';
import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../../platform/job-kernel/domain/enums/JobSource.js';
import type { JobSearchCriteria } from '../../../domain/types/JobSearchCriteria.js';
import { fetchDiscoveryJson } from '../../http/discoveryFetch.js';
import {
  logBoardFetch,
  sleepWithLog,
} from '../../utils/discoveryProgress.js';
import { isCancelError, isSkippableUnitError, logSkippedUnit } from '../../utils/adapterErrors.js';
import { sortByPostedAtDesc } from '../../utils/sortJobs.js';
import { mapWorkableJob, type WorkableJobDto } from './WorkableMapper.js';

interface WorkableSearchResponse {
  jobs?: WorkableJobDto[];
  totalSize?: number;
}

interface WorkableDetailDto extends WorkableJobDto {
  linkoutUrl?: string | null;
}

export class WorkableDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.WORKABLE;

  constructor(
    private readonly options: {
      timeoutMs?: number;
      pageDelayMs?: number;
      pageSize?: number;
      enrichDetails?: boolean;
    } = {}
  ) {}

  async *discover(
    criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const maxPages = Math.min(criteria.maxPagesPerQuery ?? 5, 10);
    const pageDelayMs = this.options.pageDelayMs ?? 350;
    const pageSize = this.options.pageSize ?? 20;
    // Detail calls rarely add linkoutUrl; off by default to keep request budget low.
    const enrichDetails = this.options.enrichDetails === true;
    const seen = new Set<string>();

    const queries: Array<{ query: string; location: string; label: string }> = [];
    for (const keyword of criteria.keywords) {
      queries.push({
        query: keyword,
        location: criteria.location,
        label: `${keyword}@${criteria.location}`,
      });
      if (criteria.includeNationwideRemote) {
        queries.push({
          query: keyword,
          location: 'United States',
          label: `${keyword}@US`,
        });
      }
    }

    for (const q of queries) {
      for (let page = 1; page <= maxPages; page += 1) {
        if (signal?.aborted) return;

        const params = new URLSearchParams({
          query: q.query,
          location: q.location,
          page: String(page),
        });
        const url = `https://jobs.workable.com/api/v1/jobs?${params.toString()}`;

        try {
          const payload = await fetchDiscoveryJson<WorkableSearchResponse>(url, {
            signal,
            timeoutMs: this.options.timeoutMs,
            retries: 2,
          });
          const rows = payload.jobs ?? [];
          if (rows.length === 0) break;

          const enriched: WorkableJobDto[] = [];
          for (const row of rows) {
            if (!row.id || seen.has(row.id)) continue;
            seen.add(row.id);

            let dto: WorkableJobDto = row;
            if (enrichDetails) {
              try {
                const detail = await fetchDiscoveryJson<WorkableDetailDto>(
                  `https://jobs.workable.com/api/v1/jobs/${encodeURIComponent(row.id)}`,
                  {
                    signal,
                    timeoutMs: this.options.timeoutMs,
                    retries: 1,
                  }
                );
                dto = { ...row, ...detail };
              } catch (error) {
                if (isCancelError(error, signal)) throw error;
              }
            }
            enriched.push(dto);
          }

          const mapped = sortByPostedAtDesc(
            enriched
              .map((row) => mapWorkableJob(row))
              .filter((job): job is DiscoveredJob => Boolean(job))
          );
          logBoardFetch(this.source, `${q.label}@page${page}`, mapped.length);
          for (const job of mapped) {
            yield job;
          }

          if (rows.length < pageSize) break;
        } catch (error) {
          if (isCancelError(error, signal)) throw error;
          if (isSkippableUnitError(error)) {
            logSkippedUnit(this.source, `${q.label}@page${page}`, error);
            break;
          }
          throw error;
        }

        if (pageDelayMs > 0) {
          await sleepWithLog(pageDelayMs, signal, {
            source: this.source,
            unit: `${q.label}@page${page}`,
          });
        }
      }
    }
  }
}
