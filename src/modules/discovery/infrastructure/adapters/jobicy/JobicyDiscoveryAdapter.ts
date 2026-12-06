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
import { mapJobicyJob, type JobicyJobDto } from './JobicyMapper.js';

interface JobicyResponse {
  jobs?: JobicyJobDto[];
  nextCursor?: string | null;
  hasMore?: boolean;
}

export class JobicyDiscoveryAdapter implements IJobDiscoveryAdapter {
  readonly source = JobSource.JOBICY;

  constructor(private readonly options: { timeoutMs?: number; pageDelayMs?: number } = {}) {}

  async *discover(
    criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob> {
    const maxPages = Math.min(criteria.maxPagesPerQuery ?? 20, 10);
    const pageDelayMs = this.options.pageDelayMs ?? 400;
    let cursor: string | undefined;
    const seen = new Set<string>();

    for (let page = 0; page < maxPages; page += 1) {
      if (signal?.aborted) return;
      const params = new URLSearchParams({ count: '50' });
      params.set('tag', 'software');
      if (cursor) params.set('cursor', cursor);

      const url = `https://jobicy.com/api/v2/remote-jobs?${params.toString()}`;
      try {
        const payload = await fetchDiscoveryJson<JobicyResponse>(url, {
          signal,
          timeoutMs: this.options.timeoutMs,
          retries: 2,
        });

        const jobs = payload.jobs ?? [];
        if (jobs.length === 0) break;

        const mapped = sortByPostedAtDesc(
          jobs
            .map((row) => mapJobicyJob(row))
            .filter((job): job is DiscoveredJob => Boolean(job?.externalId))
        );
        logBoardFetch(this.source, `page@${page}`, mapped.length);

        for (const job of mapped) {
          if (!job.externalId || seen.has(job.externalId)) continue;
          seen.add(job.externalId);
          yield job;
        }

        if (!payload.hasMore || !payload.nextCursor) break;
        cursor = payload.nextCursor;
      } catch (error) {
        if (isCancelError(error, signal)) throw error;
        if (isSkippableUnitError(error)) {
          logSkippedUnit(this.source, `page@${page}`, error);
          break;
        }
        throw error;
      }

      if (pageDelayMs > 0) {
        await sleepWithLog(pageDelayMs, signal, {
          source: this.source,
          unit: `page@${page}`,
        });
      }
    }
  }
}
