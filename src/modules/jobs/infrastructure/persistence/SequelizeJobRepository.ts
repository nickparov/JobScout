import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import type {
  ApplicationDestination,
  DiscoveredJob,
  Job,
  SponsorshipStatus,
  WorkplaceType,
} from '../../../../platform/job-kernel/domain/entities/Job.js';
import { JobSource } from '../../../../platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import type {
  IJobRepository,
  JobListPageQuery,
  JobListPageResult,
  JobUpdateFields,
} from '../../../../platform/job-kernel/application/ports/IJobRepository.js';
import { JobModel } from './JobModel.js';

function initialStatus(job: DiscoveredJob): JobStatus {
  return job.applicationUrl ? JobStatus.PENDING : JobStatus.DISCOVERED;
}

/** Strip LIKE wildcards so user input is a literal substring (SQLite). */
function sanitizeLikeLiteral(term: string): string {
  return term.replace(/[%_]/g, '');
}

function mapModel(row: JobModel): Job {
  return {
    id: row.id,
    source: row.source as JobSource,
    title: row.title,
    company: row.company,
    status: row.status as JobStatus,
    discoveredAt: new Date(row.discovered_at),
    updatedAt: new Date(row.updated_at),
    ...(row.external_id ? { externalId: row.external_id } : {}),
    ...(row.employer_requisition_id
      ? { employerRequisitionId: row.employer_requisition_id }
      : {}),
    ...(row.location ? { location: row.location } : {}),
    ...(row.workplace_type
      ? { workplaceType: row.workplace_type as WorkplaceType }
      : {}),
    ...(row.employment_type ? { employmentType: row.employment_type } : {}),
    ...(row.salary_min !== null ? { salaryMin: row.salary_min } : {}),
    ...(row.salary_max !== null ? { salaryMax: row.salary_max } : {}),
    ...(row.salary_currency ? { salaryCurrency: row.salary_currency } : {}),
    ...(row.sponsorship_status
      ? { sponsorshipStatus: row.sponsorship_status as SponsorshipStatus }
      : {}),
    ...(row.source_url ? { sourceUrl: row.source_url } : {}),
    ...(row.application_url ? { applicationUrl: row.application_url } : {}),
    ...(row.application_destination
      ? {
          applicationDestination:
            row.application_destination as ApplicationDestination,
        }
      : {}),
    ...(row.posted_at ? { postedAt: new Date(row.posted_at) } : {}),
  };
}

/** Map domain Job patch fields onto Sequelize column names. */
function toModelPatch(fields: JobUpdateFields): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (fields.source !== undefined) patch.source = fields.source;
  if (fields.externalId !== undefined) patch.external_id = fields.externalId;
  if (fields.employerRequisitionId !== undefined) {
    patch.employer_requisition_id = fields.employerRequisitionId;
  }
  if (fields.title !== undefined) patch.title = fields.title;
  if (fields.company !== undefined) patch.company = fields.company;
  if (fields.location !== undefined) patch.location = fields.location;
  if (fields.workplaceType !== undefined) {
    patch.workplace_type = fields.workplaceType;
  }
  if (fields.employmentType !== undefined) {
    patch.employment_type = fields.employmentType;
  }
  if (fields.salaryMin !== undefined) patch.salary_min = fields.salaryMin;
  if (fields.salaryMax !== undefined) patch.salary_max = fields.salaryMax;
  if (fields.salaryCurrency !== undefined) {
    patch.salary_currency = fields.salaryCurrency;
  }
  if (fields.sponsorshipStatus !== undefined) {
    patch.sponsorship_status = fields.sponsorshipStatus;
  }
  if (fields.sourceUrl !== undefined) patch.source_url = fields.sourceUrl;
  if (fields.applicationUrl !== undefined) {
    patch.application_url = fields.applicationUrl;
  }
  if (fields.applicationDestination !== undefined) {
    patch.application_destination = fields.applicationDestination;
  }
  if (fields.postedAt !== undefined) {
    patch.posted_at = fields.postedAt.toISOString();
  }
  if (fields.status !== undefined) patch.status = fields.status;
  return patch;
}

export class SequelizeJobRepository implements IJobRepository {
  async upsertDiscoveredJob(
    job: DiscoveredJob,
    options?: { preferredStatus?: JobStatus }
  ): Promise<{ job: Job; inserted: boolean }> {
    const existing = await this.findExisting(job);
    const now = new Date().toISOString();

    if (existing) {
      await JobModel.update(
        {
          title: job.title,
          company: job.company,
          location: job.location ?? null,
          workplace_type: job.workplaceType ?? null,
          employment_type: job.employmentType ?? null,
          salary_min: job.salaryMin ?? null,
          salary_max: job.salaryMax ?? null,
          salary_currency: job.salaryCurrency ?? null,
          sponsorship_status: job.sponsorshipStatus ?? null,
          source_url: job.sourceUrl ?? null,
          application_url: job.applicationUrl ?? existing.application_url,
          application_destination:
            job.applicationDestination ?? existing.application_destination,
          posted_at: job.postedAt?.toISOString() ?? null,
          external_id: job.externalId ?? existing.external_id,
          employer_requisition_id:
            job.employerRequisitionId ?? existing.employer_requisition_id,
          updated_at: now,
        },
        { where: { id: existing.id } }
      );
      const updated = await this.findById(existing.id);
      if (!updated) throw new Error('Failed to load updated job');
      return { job: updated, inserted: false };
    }

    const id = randomUUID();
    await JobModel.create({
      id,
      source: job.source,
      external_id: job.externalId ?? null,
      employer_requisition_id: job.employerRequisitionId ?? null,
      title: job.title,
      company: job.company,
      location: job.location ?? null,
      workplace_type: job.workplaceType ?? null,
      employment_type: job.employmentType ?? null,
      salary_min: job.salaryMin ?? null,
      salary_max: job.salaryMax ?? null,
      salary_currency: job.salaryCurrency ?? null,
      sponsorship_status: job.sponsorshipStatus ?? null,
      source_url: job.sourceUrl ?? null,
      application_url: job.applicationUrl ?? null,
      application_destination: job.applicationDestination ?? null,
      posted_at: job.postedAt?.toISOString() ?? null,
      status: options?.preferredStatus ?? initialStatus(job),
      discovered_at: now,
      updated_at: now,
    });

    const created = await this.findById(id);
    if (!created) throw new Error('Failed to load created job');
    return { job: created, inserted: true };
  }

  async findByStatus(status: JobStatus): Promise<Job[]> {
    const rows = await JobModel.findAll({
      where: { status },
      order: [['discovered_at', 'DESC']],
    });
    return rows.map(mapModel);
  }

  async findSubmittedJobsBetween(
    from: Date,
    toExclusive: Date
  ): Promise<Job[]> {
    const rows = await JobModel.findAll({
      where: {
        status: JobStatus.SUBMITTED,
        updated_at: {
          [Op.gte]: from.toISOString(),
          [Op.lt]: toExclusive.toISOString(),
        },
      },
      order: [['updated_at', 'ASC']],
    });
    return rows.map(mapModel);
  }

  async findById(id: string): Promise<Job | null> {
    const row = await JobModel.findByPk(id);
    return row ? mapModel(row) : null;
  }

  async findByIds(ids: string[]): Promise<Job[]> {
    if (ids.length === 0) return [];
    const rows = await JobModel.findAll({
      where: { id: { [Op.in]: ids } },
    });
    return rows.map(mapModel);
  }

  async findByApplicationUrl(applicationUrl: string): Promise<Job | null> {
    const row = await JobModel.findOne({
      where: { application_url: applicationUrl },
    });
    return row ? mapModel(row) : null;
  }

  async updateStatus(id: string, status: JobStatus): Promise<void> {
    await JobModel.update(
      { status, updated_at: new Date().toISOString() },
      { where: { id } }
    );
  }

  async updateByIds(ids: string[], fields: JobUpdateFields): Promise<Job[]> {
    if (ids.length === 0) return [];
    await JobModel.update(toModelPatch(fields), {
      where: { id: { [Op.in]: ids } },
    });
    const updated = await this.findByIds(ids);
    const byId = new Map(updated.map((job) => [job.id, job]));
    return ids.flatMap((id) => {
      const job = byId.get(id);
      return job ? [job] : [];
    });
  }

  async listAll(): Promise<Job[]> {
    const rows = await JobModel.findAll({
      order: [['discovered_at', 'DESC']],
    });
    return rows.map(mapModel);
  }

  async listPage(query: JobListPageQuery): Promise<JobListPageResult> {
    if (query.statuses.length === 0) {
      return { items: [], total: 0 };
    }

    const sortColumn =
      query.sortBy === 'status' ? 'status' : 'discovered_at';
    const sortDir = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    const secondaryOrder: [string, string] =
      query.sortBy === 'status'
        ? ['discovered_at', 'DESC']
        : ['status', 'ASC'];

    const where: Record<string | symbol, unknown> = {
      status: { [Op.in]: query.statuses },
    };
    const q = query.q?.trim();
    if (q) {
      const literal = sanitizeLikeLiteral(q);
      if (literal.length > 0) {
        const pattern = `%${literal}%`;
        where[Op.or] = [
          { title: { [Op.like]: pattern } },
          { company: { [Op.like]: pattern } },
          { location: { [Op.like]: pattern } },
          { source: { [Op.like]: pattern } },
          { application_url: { [Op.like]: pattern } },
        ];
      }
    }

    const { rows, count } = await JobModel.findAndCountAll({
      where,
      order: [[sortColumn, sortDir], secondaryOrder],
      limit: query.limit,
      offset: query.offset,
    });

    return { items: rows.map(mapModel), total: count };
  }

  async deleteById(id: string): Promise<boolean> {
    const deleted = await JobModel.destroy({ where: { id } });
    return deleted > 0;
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

  private async findExisting(job: DiscoveredJob): Promise<JobModel | null> {
    if (job.externalId) {
      const byExternal = await JobModel.findOne({
        where: { source: job.source, external_id: job.externalId },
      });
      if (byExternal) return byExternal;
    }
    if (job.applicationUrl) {
      const byUrl = await JobModel.findOne({
        where: { application_url: job.applicationUrl },
      });
      if (byUrl) return byUrl;
    }
    if (job.employerRequisitionId) {
      const byReq = await JobModel.findOne({
        where: { employer_requisition_id: job.employerRequisitionId },
      });
      if (byReq) return byReq;
    }
    return null;
  }
}
