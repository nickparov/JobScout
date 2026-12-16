import { randomUUID } from 'node:crypto';
import type { DiscoveredJob, Job } from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import type {
  IJobRepository,
  JobListPageQuery,
  JobListPageResult,
  JobUpdateFields,
} from '../../../../platform/job-kernel/application/ports/IJobRepository.js';

function initialStatus(job: DiscoveredJob): JobStatus {
  if (job.applicationUrl) return JobStatus.PENDING;
  return JobStatus.DISCOVERED;
}

function jobMatchesSearch(job: Job, q: string): boolean {
  const haystacks = [
    job.title,
    job.company,
    job.location,
    job.source,
    job.applicationUrl,
  ];
  return haystacks.some(
    (value) => typeof value === 'string' && value.toLowerCase().includes(q)
  );
}

export class InMemoryJobRepository implements IJobRepository {
  private readonly jobs = new Map<string, Job>();

  async upsertDiscoveredJob(
    job: DiscoveredJob,
    options?: { preferredStatus?: JobStatus }
  ): Promise<{ job: Job; inserted: boolean }> {
    const existing = this.findExisting(job);
    const now = new Date();

    if (existing) {
      const updated: Job = {
        ...existing,
        title: job.title,
        company: job.company,
        ...(job.location !== undefined ? { location: job.location } : {}),
        ...(job.workplaceType !== undefined ? { workplaceType: job.workplaceType } : {}),
        ...(job.employmentType !== undefined ? { employmentType: job.employmentType } : {}),
        ...(job.salaryMin !== undefined ? { salaryMin: job.salaryMin } : {}),
        ...(job.salaryMax !== undefined ? { salaryMax: job.salaryMax } : {}),
        ...(job.salaryCurrency !== undefined ? { salaryCurrency: job.salaryCurrency } : {}),
        ...(job.sponsorshipStatus !== undefined
          ? { sponsorshipStatus: job.sponsorshipStatus }
          : {}),
        ...(job.sourceUrl !== undefined ? { sourceUrl: job.sourceUrl } : {}),
        ...(job.applicationUrl !== undefined ? { applicationUrl: job.applicationUrl } : {}),
        ...(job.applicationDestination !== undefined
          ? { applicationDestination: job.applicationDestination }
          : {}),
        ...(job.postedAt !== undefined ? { postedAt: job.postedAt } : {}),
        ...(job.externalId !== undefined ? { externalId: job.externalId } : {}),
        ...(job.employerRequisitionId !== undefined
          ? { employerRequisitionId: job.employerRequisitionId }
          : {}),
        updatedAt: now,
        status: existing.status,
      };
      this.jobs.set(existing.id, updated);
      return { job: updated, inserted: false };
    }

    const created: Job = {
      id: randomUUID(),
      source: job.source,
      title: job.title,
      company: job.company,
      discoveredAt: now,
      updatedAt: now,
      status: options?.preferredStatus ?? initialStatus(job),
      ...(job.externalId !== undefined ? { externalId: job.externalId } : {}),
      ...(job.employerRequisitionId !== undefined
        ? { employerRequisitionId: job.employerRequisitionId }
        : {}),
      ...(job.location !== undefined ? { location: job.location } : {}),
      ...(job.workplaceType !== undefined ? { workplaceType: job.workplaceType } : {}),
      ...(job.employmentType !== undefined ? { employmentType: job.employmentType } : {}),
      ...(job.salaryMin !== undefined ? { salaryMin: job.salaryMin } : {}),
      ...(job.salaryMax !== undefined ? { salaryMax: job.salaryMax } : {}),
      ...(job.salaryCurrency !== undefined ? { salaryCurrency: job.salaryCurrency } : {}),
      ...(job.sponsorshipStatus !== undefined
        ? { sponsorshipStatus: job.sponsorshipStatus }
        : {}),
      ...(job.sourceUrl !== undefined ? { sourceUrl: job.sourceUrl } : {}),
      ...(job.applicationUrl !== undefined ? { applicationUrl: job.applicationUrl } : {}),
      ...(job.applicationDestination !== undefined
        ? { applicationDestination: job.applicationDestination }
        : {}),
      ...(job.postedAt !== undefined ? { postedAt: job.postedAt } : {}),
    };
    this.jobs.set(created.id, created);
    return { job: created, inserted: true };
  }

  async findByStatus(status: JobStatus): Promise<Job[]> {
    return [...this.jobs.values()].filter((job) => job.status === status);
  }

  async findSubmittedJobsBetween(
    from: Date,
    toExclusive: Date
  ): Promise<Job[]> {
    const fromMs = from.getTime();
    const toMs = toExclusive.getTime();
    return [...this.jobs.values()].filter(
      (job) =>
        job.status === JobStatus.SUBMITTED &&
        job.updatedAt.getTime() >= fromMs &&
        job.updatedAt.getTime() < toMs
    );
  }

  async findById(id: string): Promise<Job | null> {
    return this.jobs.get(id) ?? null;
  }

  async findByIds(ids: string[]): Promise<Job[]> {
    const jobs: Job[] = [];
    for (const id of ids) {
      const job = this.jobs.get(id);
      if (job) jobs.push(job);
    }
    return jobs;
  }

  async findByApplicationUrl(applicationUrl: string): Promise<Job | null> {
    for (const job of this.jobs.values()) {
      if (job.applicationUrl === applicationUrl) return job;
    }
    return null;
  }

  async updateStatus(id: string, status: JobStatus): Promise<void> {
    const existing = this.jobs.get(id);
    if (!existing) return;
    this.jobs.set(id, { ...existing, status, updatedAt: new Date() });
  }

  async updateByIds(ids: string[], fields: JobUpdateFields): Promise<Job[]> {
    const now = new Date();
    const items: Job[] = [];
    for (const id of ids) {
      const existing = this.jobs.get(id);
      if (!existing) continue;
      const updated: Job = { ...existing, ...fields, updatedAt: now };
      this.jobs.set(id, updated);
      items.push(updated);
    }
    return items;
  }

  async listAll(): Promise<Job[]> {
    return [...this.jobs.values()];
  }

  async listPage(query: JobListPageQuery): Promise<JobListPageResult> {
    const statusSet = new Set(query.statuses);
    let items = [...this.jobs.values()].filter((job) => statusSet.has(job.status));

    const q = query.q?.trim().toLowerCase();
    if (q) {
      items = items.filter((job) => jobMatchesSearch(job, q));
    }

    items.sort((a, b) => {
      let primary = 0;
      if (query.sortBy === 'status') {
        primary = a.status.localeCompare(b.status);
      } else {
        primary = a.discoveredAt.getTime() - b.discoveredAt.getTime();
      }
      if (query.sortDir === 'desc') primary = -primary;
      if (primary !== 0) return primary;
      if (query.sortBy === 'status') {
        return b.discoveredAt.getTime() - a.discoveredAt.getTime();
      }
      return a.status.localeCompare(b.status);
    });

    const total = items.length;
    items = items.slice(query.offset, query.offset + query.limit);
    return { items, total };
  }

  async deleteById(id: string): Promise<boolean> {
    return this.jobs.delete(id);
  }

  async stats(): Promise<{
    total: number;
    byStatus: Record<string, number>;
    withApplicationUrl: number;
    withoutApplicationUrl: number;
  }> {
    const all = await this.listAll();
    const byStatus: Record<string, number> = {};
    let withApplicationUrl = 0;
    let withoutApplicationUrl = 0;
    for (const job of all) {
      byStatus[job.status] = (byStatus[job.status] ?? 0) + 1;
      if (job.applicationUrl) withApplicationUrl += 1;
      else withoutApplicationUrl += 1;
    }
    return { total: all.length, byStatus, withApplicationUrl, withoutApplicationUrl };
  }

  private findExisting(job: DiscoveredJob): Job | undefined {
    for (const existing of this.jobs.values()) {
      if (
        job.externalId &&
        existing.source === job.source &&
        existing.externalId === job.externalId
      ) {
        return existing;
      }
      if (
        job.applicationUrl &&
        existing.applicationUrl &&
        existing.applicationUrl === job.applicationUrl
      ) {
        return existing;
      }
      if (
        job.employerRequisitionId &&
        existing.employerRequisitionId &&
        existing.employerRequisitionId === job.employerRequisitionId
      ) {
        return existing;
      }
    }
    return undefined;
  }
}
