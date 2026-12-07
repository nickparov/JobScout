import { resolve } from 'node:path';
import type { IJobRepository } from '../../../platform/job-kernel/application/ports/IJobRepository.js';
import type { IJobDiscoveryAdapter } from '../application/ports/IJobDiscoveryAdapter.js';
import { JobDeduplicationService } from '../../../platform/job-kernel/application/services/JobDeduplicationService.js';
import { JobDiscoveryService } from '../application/services/JobDiscoveryService.js';
import { JobFilteringService } from '../application/services/JobFilteringService.js';
import { DiscoverJobs } from '../application/use-cases/DiscoverJobs.js';
import { JsonCompanyBoardRegistry } from '../infrastructure/CompanyBoardRegistry.js';
import { AshbyDiscoveryAdapter } from '../infrastructure/adapters/ashby/AshbyDiscoveryAdapter.js';
import { GreenhouseDiscoveryAdapter } from '../infrastructure/adapters/greenhouse/GreenhouseDiscoveryAdapter.js';
import { HimalayasDiscoveryAdapter } from '../infrastructure/adapters/himalayas/HimalayasDiscoveryAdapter.js';
import { JobicyDiscoveryAdapter } from '../infrastructure/adapters/jobicy/JobicyDiscoveryAdapter.js';
import { LeverDiscoveryAdapter } from '../infrastructure/adapters/lever/LeverDiscoveryAdapter.js';
import { RecruiteeDiscoveryAdapter } from '../infrastructure/adapters/recruitee/RecruiteeDiscoveryAdapter.js';
import { RipplingDiscoveryAdapter } from '../infrastructure/adapters/rippling/RipplingDiscoveryAdapter.js';
import { SmartRecruitersDiscoveryAdapter } from '../infrastructure/adapters/smartrecruiters/SmartRecruitersDiscoveryAdapter.js';
import { WorkableDiscoveryAdapter } from '../infrastructure/adapters/workable/WorkableDiscoveryAdapter.js';
import { WorkdayDiscoveryAdapter } from '../infrastructure/adapters/workday/WorkdayDiscoveryAdapter.js';

export interface DiscoveryStackOptions {
  companyBoardsPath: string;
  httpTimeoutMs: number;
  jobRepository: IJobRepository;
  /** When true, log active board counts (API startup). */
  logBoardSummary?: boolean;
}

export interface DiscoveryStack {
  registry: JsonCompanyBoardRegistry;
  discoveryAdapters: IJobDiscoveryAdapter[];
  discoveryService: JobDiscoveryService;
  discoverJobs: DiscoverJobs;
}

export function createDiscoveryStack(
  options: DiscoveryStackOptions
): DiscoveryStack {
  const boardsPath = resolve(options.companyBoardsPath);
  const registry = new JsonCompanyBoardRegistry(boardsPath);

  if (options.logBoardSummary) {
    const activeBoards = registry.listAll().filter((b) => b.active);
    const boardsByAts = new Map<string, number>();
    for (const board of activeBoards) {
      boardsByAts.set(board.atsType, (boardsByAts.get(board.atsType) ?? 0) + 1);
    }
    console.log(
      `Company boards: path=${boardsPath} active=${activeBoards.length}` +
        (activeBoards.length === 0
          ? ' (adapters will return 0 candidates — check COMPANY_BOARDS_PATH)'
          : ` byAts=${[...boardsByAts.entries()].map(([k, v]) => `${k}:${v}`).join(',')}`)
    );
  }

  const httpTimeout = options.httpTimeoutMs;
  const discoveryAdapters: IJobDiscoveryAdapter[] = [
    new GreenhouseDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new LeverDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new AshbyDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new HimalayasDiscoveryAdapter({ timeoutMs: httpTimeout }),
    new SmartRecruitersDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new RecruiteeDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new JobicyDiscoveryAdapter({ timeoutMs: httpTimeout }),
    new WorkdayDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
    new WorkableDiscoveryAdapter({ timeoutMs: httpTimeout }),
    new RipplingDiscoveryAdapter(registry, { timeoutMs: httpTimeout }),
  ];

  const discoveryService = new JobDiscoveryService(
    discoveryAdapters,
    options.jobRepository,
    new JobFilteringService(),
    new JobDeduplicationService()
  );

  return {
    registry,
    discoveryAdapters,
    discoveryService,
    discoverJobs: new DiscoverJobs(discoveryService),
  };
}
