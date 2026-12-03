export type AtsType =
  | 'greenhouse'
  | 'lever'
  | 'ashby'
  | 'smartrecruiters'
  | 'recruitee'
  | 'workday'
  | 'rippling';

export interface CompanyBoard {
  atsType: AtsType;
  boardIdentifier: string;
  employerName: string;
  lastValidatedAt?: string;
  active: boolean;
  /**
   * Workday only: myworkdayjobs host, e.g. `nvidia.wd5.myworkdayjobs.com`.
   * When set with `careerSite`, `boardIdentifier` is the tenant.
   */
  host?: string;
  /** Workday only: career site path segment, e.g. `NVIDIAExternalCareerSite`. */
  careerSite?: string;
}
