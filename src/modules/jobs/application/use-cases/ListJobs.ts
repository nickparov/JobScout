import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import type {
  IJobRepository,
  JobListPageResult,
  JobListSortBy,
  JobListSortDir,
} from '../../../../platform/job-kernel/application/ports/IJobRepository.js';

export const LIST_JOBS_PAGE_SIZE = 50;

export const DEFAULT_LIST_STATUSES: JobStatus[] = [
  JobStatus.PENDING,
  JobStatus.SUBMITTED,
];

export interface ListJobsInput {
  page?: number;
  sortBy?: JobListSortBy;
  sortDir?: JobListSortDir;
  statuses?: JobStatus[];
  q?: string;
}

export interface ListJobsResult extends JobListPageResult {
  page: number;
  pageSize: number;
  totalPages: number;
}

export class ListJobs {
  constructor(private readonly repository: IJobRepository) {}

  async execute(input: ListJobsInput = {}): Promise<ListJobsResult> {
    const page = Math.max(1, input.page ?? 1);
    const pageSize = LIST_JOBS_PAGE_SIZE;
    const sortBy = input.sortBy ?? 'status';
    const sortDir = input.sortDir ?? 'asc';
    const statuses = input.statuses?.length
      ? input.statuses
      : DEFAULT_LIST_STATUSES;
    const q = input.q?.trim() ? input.q.trim() : undefined;

    const result = await this.repository.listPage({
      statuses,
      sortBy,
      sortDir,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      ...(q ? { q } : {}),
    });

    const totalPages = Math.max(1, Math.ceil(result.total / pageSize));

    return {
      ...result,
      page,
      pageSize,
      totalPages,
    };
  }
}
