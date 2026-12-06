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
import { mapHimalayasJob, type HimalayasJobDto } from './HimalayasMapper.js';

interface HimalayasResponse {
  jobs?: HimalayasJobDto[];
  nextCursor?: string | null;
  totalCount?: number;
}

export class HimalayasDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.HIMALAYAS;

  constructor(private readonly options: { timeoutMs?: number; pageDelayMs?: number } = {}) {}

  async *discover(
    criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const maxPages = criteria.maxPagesPerQuery ?? 20;
    const pageDelayMs = this.options.pageDelayMs ?? 300;
    const seen = new Set<string>();

    if (criteria.keywords.length > 0) {
      try {
        for await (const job of this.searchByKeywords(criteria, seen, signal)) {
          yield job;
        }
        return;
      } catch (error) {
        if (isCancelError(error, signal)) throw error;
        logSkippedUnit(this.source, 'search', error);
      }
    }

    yield* this.browseFeed(maxPages, pageDelayMs, seen, signal);
  }

  private async *searchByKeywords(
    criteria: JobSearchCriteria,
    seen: Set<string>,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const maxPages = criteria.maxPagesPerQuery ?? 20;
    const pageDelayMs = this.options.pageDelayMs ?? 300;

    for (const keyword of criteria.keywords) {
      for (let page = 1; page <= maxPages; page += 1) {
        if (signal?.aborted) return;
        const params = new URLSearchParams({
          q: keyword,
          country: 'US',
          sort: 'recent',
          page: String(page),
        });
        const url = `https://himalayas.app/jobs/api/search?${params.toString()}`;
        try {
          const payload = await fetchDiscoveryJson<HimalayasResponse>(url, {
            signal,
            timeoutMs: this.options.timeoutMs,
            retries: 2,
          });

          const jobs = payload.jobs ?? [];
          if (jobs.length === 0) break;

          const mapped = sortByPostedAtDesc(
            jobs
              .map((row) => mapHimalayasJob(row))
              .filter((job): job is DiscoveredJob => Boolean(job?.externalId))
          );
          logBoardFetch(this.source, `search:${keyword}@${page}`, mapped.length);

          for (const job of mapped) {
            if (!job.externalId || seen.has(job.externalId)) continue;
            seen.add(job.externalId);
            yield job;
          }
        } catch (error) {
          if (isCancelError(error, signal)) throw error;
          if (isSkippableUnitError(error)) {
            logSkippedUnit(this.source, `search:${keyword}@${page}`, error);
            break;
          }
          throw error;
        }

        if (pageDelayMs > 0) {
          await sleepWithLog(pageDelayMs, signal, {
            source: this.source,
            unit: `search:${keyword}@${page}`,
          });
        }
      }
    }
  }

  private async *browseFeed(
    maxPages: number,
    pageDelayMs: number,
    seen: Set<string>,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    let cursor: string | undefined;

    for (let page = 0; page < maxPages; page += 1) {
      if (signal?.aborted) return;
      const params = new URLSearchParams({ limit: '20' });
      if (cursor) params.set('cursor', cursor);

      const url = `https://himalayas.app/jobs/api?${params.toString()}`;
      try {
        const payload = await fetchDiscoveryJson<HimalayasResponse>(url, {
          signal,
          timeoutMs: this.options.timeoutMs,
          retries: 2,
        });

        const jobs = payload.jobs ?? [];
        if (jobs.length === 0) break;

        const mapped = sortByPostedAtDesc(
          jobs
            .map((row) => mapHimalayasJob(row))
            .filter((job): job is DiscoveredJob => Boolean(job?.externalId))
        );
        logBoardFetch(this.source, `browse@${page}`, mapped.length);

        for (const job of mapped) {
          if (!job.externalId || seen.has(job.externalId)) continue;
          seen.add(job.externalId);
          yield job;
        }

        if (!payload.nextCursor) break;
        cursor = payload.nextCursor;
      } catch (error) {
        if (isCancelError(error, signal)) throw error;
        if (isSkippableUnitError(error)) {
          logSkippedUnit(this.source, `browse@${page}`, error);
          break;
        }
        throw error;
      }

      if (pageDelayMs > 0) {
        await sleepWithLog(pageDelayMs, signal, {
          source: this.source,
          unit: `browse@${page}`,
        });
      }
    }
  }
}
