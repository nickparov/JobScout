import type { DiscoveredJob } from '../../../../platform/job-kernel/domain/entities/Job.js';

function canonicalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    const drop = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']);
    for (const key of [...parsed.searchParams.keys()]) {
      if (drop.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString().replace(/\/$/, '').toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

function similarityKey(job: DiscoveredJob): string {
  return [
    job.company.trim().toLowerCase(),
    job.title.trim().toLowerCase(),
    (job.location ?? '').trim().toLowerCase(),
  ].join('|');
}

export class JobDeduplicationService {
  private readonly seenExternalIds = new Set<string>();
  private readonly seenApplicationUrls = new Set<string>();
  private readonly seenRequisitionIds = new Set<string>();
  private readonly seenSimilarity = new Set<string>();

  reset(): void {
    this.seenExternalIds.clear();
    this.seenApplicationUrls.clear();
    this.seenRequisitionIds.clear();
    this.seenSimilarity.clear();
  }

  /**
   * Returns true when this job is a duplicate of one already seen in this run.
   * Priority: source:externalId → applicationUrl → employerRequisitionId → similarity.
   */
  isDuplicate(job: DiscoveredJob): boolean {
    if (job.externalId) {
      const key = `${job.source}:${job.externalId}`;
      if (this.seenExternalIds.has(key)) return true;
      this.seenExternalIds.add(key);
      this.seedSecondaryKeys(job);
      return false;
    }

    if (job.applicationUrl) {
      const urlKey = canonicalizeUrl(job.applicationUrl);
      if (this.seenApplicationUrls.has(urlKey)) return true;
      this.seenApplicationUrls.add(urlKey);
      this.seedSecondaryKeys(job);
      return false;
    }

    if (job.employerRequisitionId) {
      const reqKey = job.employerRequisitionId.trim().toLowerCase();
      if (this.seenRequisitionIds.has(reqKey)) return true;
      this.seenRequisitionIds.add(reqKey);
      this.seenSimilarity.add(similarityKey(job));
      return false;
    }

    const sim = similarityKey(job);
    if (this.seenSimilarity.has(sim)) return true;
    this.seenSimilarity.add(sim);
    return false;
  }

  createSourceSeenSet(): Set<string> {
    return new Set<string>();
  }

  private seedSecondaryKeys(job: DiscoveredJob): void {
    if (job.applicationUrl) {
      this.seenApplicationUrls.add(canonicalizeUrl(job.applicationUrl));
    }
    if (job.employerRequisitionId) {
      this.seenRequisitionIds.add(job.employerRequisitionId.trim().toLowerCase());
    }
    this.seenSimilarity.add(similarityKey(job));
  }
}
