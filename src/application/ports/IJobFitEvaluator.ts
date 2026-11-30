export type FitDecision = 'STRONG' | 'GOOD' | 'WEAK' | 'NO_FIT';

export type FitSeniority = 'junior' | 'mid' | 'senior' | 'unknown';

export type FitSponsorshipSignal = 'SUPPORTED' | 'NOT_SUPPORTED' | 'UNKNOWN';

export interface JobFitInput {
  evidenceRef: string;
  title: string;
  company: string;
  location?: string | undefined;
  workplaceType?: string | undefined;
  description?: string | undefined;
  applicationUrl?: string | undefined;
  sourceUrl?: string | undefined;
  sponsorshipStatus?: FitSponsorshipSignal | undefined;
  employmentType?: string | undefined;
}

export interface JobFitResult {
  evidenceRef: string;
  score: number;
  decision: FitDecision;
  seniorityFit: FitSeniority;
  sponsorshipSignal: FitSponsorshipSignal;
  reasons: string[];
  mismatches: string[];
  dimensions: {
    stack: number;
    seniority: number;
    roleShape: number;
    preferences: number;
  };
}

export interface IJobFitEvaluator {
  evaluate(
    jobs: JobFitInput[],
    options: { careerProfile: string; signal: AbortSignal }
  ): Promise<JobFitResult[]>;
}
