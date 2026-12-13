import type { JobSource } from '../../../../platform/job-kernel/domain/enums/JobSource.js';
import type { DiscoveryResult } from '../../domain/types/DiscoveryResult.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';
import type { JobDiscoveryService, DiscoverOptions } from '../services/JobDiscoveryService.js';

export interface DiscoverJobsInput {
  criteria: JobSearchCriteria;
  source?: JobSource;
  signal?: AbortSignal;
  persist?: boolean;
  adapterConcurrency?: number;
  onJob?: DiscoverOptions['onJob'];
  onCounters?: DiscoverOptions['onCounters'];
  onProgress?: DiscoverOptions['onProgress'];
}

export class DiscoverJobs {
  constructor(private readonly discoveryService: JobDiscoveryService) {}

  execute(input: DiscoverJobsInput): Promise<DiscoveryResult> {
    const options: DiscoverOptions = {
      criteria: input.criteria,
    };
    if (input.source !== undefined) options.source = input.source;
    if (input.signal !== undefined) options.signal = input.signal;
    if (input.persist !== undefined) options.persist = input.persist;
    if (input.adapterConcurrency !== undefined) {
      options.adapterConcurrency = input.adapterConcurrency;
    }
    if (input.onJob !== undefined) options.onJob = input.onJob;
    if (input.onCounters !== undefined) options.onCounters = input.onCounters;
    if (input.onProgress !== undefined) options.onProgress = input.onProgress;
    return this.discoveryService.discover(options);
  }
}
