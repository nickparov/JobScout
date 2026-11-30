import { describe, expect, it } from 'vitest';
import { JobStatus } from '../../src/domain/enums/JobStatus.js';
import type { FitDecision } from '../../src/application/ports/IJobFitEvaluator.js';

function fitToStatus(decision: FitDecision): JobStatus {
  if (decision === 'STRONG' || decision === 'GOOD') return JobStatus.PENDING;
  if (decision === 'WEAK') return JobStatus.NEEDS_REVIEW;
  return JobStatus.SKIPPED;
}

describe('fit status routing', () => {
  it('maps STRONG/GOOD to PENDING', () => {
    expect(fitToStatus('STRONG')).toBe(JobStatus.PENDING);
    expect(fitToStatus('GOOD')).toBe(JobStatus.PENDING);
  });

  it('maps WEAK to NEEDS_REVIEW', () => {
    expect(fitToStatus('WEAK')).toBe(JobStatus.NEEDS_REVIEW);
  });

  it('maps NO_FIT to SKIPPED', () => {
    expect(fitToStatus('NO_FIT')).toBe(JobStatus.SKIPPED);
  });
});
