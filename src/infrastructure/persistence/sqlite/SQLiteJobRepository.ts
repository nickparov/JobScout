import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  ApplicationDestination,
  DiscoveredJob,
  Job,
  SponsorshipStatus,
  WorkplaceType,
} from '../../../domain/entities/Job.js';
import { JobSource } from '../../../domain/enums/JobSource.js';
import { JobStatus } from '../../../domain/enums/JobStatus.js';
import type {
  IJobRepository,
  JobListPageQuery,
  JobListPageResult,
} from '../../../application/ports/IJobRepository.js';

interface JobRow {
  id: string;
  source: string;
  external_id: string | null;
  employer_requisition_id: string | null;
  title: string;
  company: string;
  location: string | null;
  workplace_type: string | null;
  employment_type: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  sponsorship_status: string | null;
  source_url: string | null;
  application_url: string | null;
  application_destination: string | null;
  posted_at: string | null;
  status: string;
  discovered_at: string;
  updated_at: string;
}

function initialStatus(job: DiscoveredJob): JobStatus {
  return job.applicationUrl ? JobStatus.PENDING : JobStatus.DISCOVERED;
}

function mapRow(row: JobRow): Job {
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
    ...(row.workplace_type ? { workplaceType: row.workplace_type as WorkplaceType } : {}),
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
      ? { applicationDestination: row.application_destination as ApplicationDestination }
      : {}),
    ...(row.posted_at ? { postedAt: new Date(row.posted_at) } : {}),
  };
}

export class SQLiteJobRepository implements IJobRepository {
  constructor(private readonly db: Database.Database) {}

  async upsertDiscoveredJob(
    job: DiscoveredJob,
    options?: { preferredStatus?: JobStatus }
  ): Promise<{ job: Job; inserted: boolean }> {
    const existing = this.findExisting(job);
    const now = new Date().toISOString();

    if (existing) {
      this.db
        .prepare(
          `UPDATE jobs SET
            title = @title,
            company = @company,
            location = @location,
            workplace_type = @workplace_type,
            employment_type = @employment_type,
            salary_min = @salary_min,
            salary_max = @salary_max,
            salary_currency = @salary_currency,
            sponsorship_status = @sponsorship_status,
            source_url = @source_url,
            application_url = COALESCE(@application_url, application_url),
            application_destination = COALESCE(@application_destination, application_destination),
            posted_at = @posted_at,
            external_id = COALESCE(@external_id, external_id),
            employer_requisition_id = COALESCE(@employer_requisition_id, employer_requisition_id),
            updated_at = @updated_at
          WHERE id = @id`
        )
        .run({
          id: existing.id,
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
          external_id: job.externalId ?? null,
          employer_requisition_id: job.employerRequisitionId ?? null,
          updated_at: now,
        });
      const updated = await this.findById(existing.id);
      if (!updated) throw new Error('Failed to load updated job');
      return { job: updated, inserted: false };
    }

    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO jobs (
          id, source, external_id, employer_requisition_id, title, company, location, workplace_type,
          employment_type, salary_min, salary_max, salary_currency, sponsorship_status,
          source_url, application_url, application_destination, posted_at, status, discovered_at, updated_at
        ) VALUES (
          @id, @source, @external_id, @employer_requisition_id, @title, @company, @location, @workplace_type,
          @employment_type, @salary_min, @salary_max, @salary_currency, @sponsorship_status,
          @source_url, @application_url, @application_destination, @posted_at, @status, @discovered_at, @updated_at
        )`
      )
      .run({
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
    const rows = this.db
      .prepare('SELECT * FROM jobs WHERE status = ? ORDER BY discovered_at DESC')
      .all(status) as JobRow[];
    return rows.map(mapRow);
  }

  async findById(id: string): Promise<Job | null> {
    const row = this.db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as
      | JobRow
      | undefined;
    return row ? mapRow(row) : null;
  }

  async findByApplicationUrl(applicationUrl: string): Promise<Job | null> {
    const row = this.db
      .prepare('SELECT * FROM jobs WHERE application_url = ?')
      .get(applicationUrl) as JobRow | undefined;
    return row ? mapRow(row) : null;
  }

  async updateStatus(id: string, status: JobStatus): Promise<void> {
    this.db
      .prepare('UPDATE jobs SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, new Date().toISOString(), id);
  }

  async listAll(): Promise<Job[]> {
    const rows = this.db
      .prepare('SELECT * FROM jobs ORDER BY discovered_at DESC')
      .all() as JobRow[];
    return rows.map(mapRow);
  }

  async listPage(query: JobListPageQuery): Promise<JobListPageResult> {
    if (query.statuses.length === 0) {
      return { items: [], total: 0 };
    }

    const placeholders = query.statuses.map(() => '?').join(', ');
    const sortColumn =
      query.sortBy === 'status' ? 'status' : 'discovered_at';
    const sortDir = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    const secondary =
      query.sortBy === 'status'
        ? ', discovered_at DESC'
        : ', status ASC';

    const totalRow = this.db
      .prepare(
        `SELECT COUNT(*) AS count FROM jobs WHERE status IN (${placeholders})`
      )
      .get(...query.statuses) as { count: number };

    const rows = this.db
      .prepare(
        `SELECT * FROM jobs
         WHERE status IN (${placeholders})
         ORDER BY ${sortColumn} ${sortDir}${secondary}
         LIMIT ? OFFSET ?`
      )
      .all(...query.statuses, query.limit, query.offset) as JobRow[];

    return { items: rows.map(mapRow), total: totalRow.count };
  }

  async deleteById(id: string): Promise<boolean> {
    const result = this.db.prepare('DELETE FROM jobs WHERE id = ?').run(id);
    return result.changes > 0;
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
    if (job.externalId) {
      const row = this.db
        .prepare('SELECT * FROM jobs WHERE source = ? AND external_id = ?')
        .get(job.source, job.externalId) as JobRow | undefined;
      if (row) return mapRow(row);
    }
    if (job.applicationUrl) {
      const row = this.db
        .prepare('SELECT * FROM jobs WHERE application_url = ?')
        .get(job.applicationUrl) as JobRow | undefined;
      if (row) return mapRow(row);
    }
    if (job.employerRequisitionId) {
      const row = this.db
        .prepare('SELECT * FROM jobs WHERE employer_requisition_id = ?')
        .get(job.employerRequisitionId) as JobRow | undefined;
      if (row) return mapRow(row);
    }
    return undefined;
  }
}
