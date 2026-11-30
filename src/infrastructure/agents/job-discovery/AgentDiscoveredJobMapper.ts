/**
 * Maps agent registration input + trusted evidence records → DiscoveredJob.
 *
 * Prefers verified evidence fields; optional agent-supplied fields fill gaps only.
 * Uses ATS sourceId when known, otherwise JobSource.WEB.
 * Returns { error } instead of inventing title/company or writing without evidence.
 */
import type { DiscoveredJob, WorkplaceType } from '../../../domain/entities/Job.js';
import { JobSource } from '../../../domain/enums/JobSource.js';
import type { EvidenceRecord } from '../../../application/services/DiscoveryRunContext.js';

const SOURCE_BY_ID: Record<string, JobSource> = {
  GREENHOUSE: JobSource.GREENHOUSE,
  LEVER: JobSource.LEVER,
  ASHBY: JobSource.ASHBY,
  HIMALAYAS: JobSource.HIMALAYAS,
  SMARTRECRUITERS: JobSource.SMARTRECRUITERS,
  RECRUITEE: JobSource.RECRUITEE,
  JOBICY: JobSource.JOBICY,
  WORKDAY: JobSource.WORKDAY,
  WORKABLE: JobSource.WORKABLE,
  RIPPLING: JobSource.RIPPLING,
};

function asWorkplace(value?: string): WorkplaceType | undefined {
  if (!value) return undefined;
  const upper = value.toUpperCase();
  if (upper === 'REMOTE' || upper === 'HYBRID' || upper === 'ONSITE') {
    return upper;
  }
  return undefined;
}

export interface AgentJobCandidateInput {
  evidenceRefs: string[];
  title?: string | undefined;
  company?: string | undefined;
  location?: string | undefined;
  workplaceType?: string | undefined;
  sourceUrl?: string | undefined;
  applicationUrl?: string | undefined;
  externalId?: string | undefined;
  postedAt?: string | undefined;
  employmentType?: string | undefined;
  sponsorshipStatus?: 'SUPPORTED' | 'NOT_SUPPORTED' | 'UNKNOWN' | undefined;
}

export function mapAgentCandidate(
  input: AgentJobCandidateInput,
  evidence: EvidenceRecord[]
): DiscoveredJob | { error: string } {
  if (evidence.length === 0) {
    return { error: 'INVALID_EVIDENCE' };
  }

  const primary = evidence[0]!;
  const title = input.title ?? primary.title;
  const company = input.company ?? primary.company;
  if (!title || !company) {
    return { error: 'MISSING_TITLE_OR_COMPANY' };
  }

  const sourceUrl = input.sourceUrl ?? primary.sourceUrl ?? primary.url;
  const applicationUrl = input.applicationUrl ?? primary.applicationUrl;
  const sourceFromEvidence = primary.sourceId
    ? SOURCE_BY_ID[primary.sourceId.toUpperCase()]
    : undefined;
  const workplaceType =
    asWorkplace(input.workplaceType) ?? asWorkplace(primary.workplaceType);
  const location = input.location ?? primary.location;
  const employmentType = input.employmentType ?? primary.employmentType;
  const sponsorshipStatus =
    input.sponsorshipStatus ?? primary.sponsorshipStatus;
  const externalId = input.externalId ?? primary.externalId;
  const postedAtRaw = input.postedAt ?? primary.postedAt;
  const postedAt = postedAtRaw ? new Date(postedAtRaw) : undefined;

  const job: DiscoveredJob = {
    source: sourceFromEvidence ?? JobSource.WEB,
    title,
    company,
    ...(location ? { location } : {}),
    ...(workplaceType ? { workplaceType } : {}),
    ...(employmentType ? { employmentType } : {}),
    ...(sponsorshipStatus ? { sponsorshipStatus } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(applicationUrl ? { applicationUrl } : {}),
    ...(externalId ? { externalId } : {}),
    ...(postedAt && !Number.isNaN(postedAt.getTime()) ? { postedAt } : {}),
  };

  return job;
}
