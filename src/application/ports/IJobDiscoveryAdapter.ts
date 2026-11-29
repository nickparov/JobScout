import type { DiscoveredJob } from '../../domain/entities/Job.js';
import type { JobSource } from '../../domain/enums/JobSource.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';

export interface IJobDiscoveryAdapter {
  readonly source: JobSource;

  discover(
    criteria: JobSearchCriteria,
    signal?: AbortSignal
  ): AsyncIterable<DiscoveredJob>;
}
