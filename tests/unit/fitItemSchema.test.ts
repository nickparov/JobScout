import { describe, expect, it } from 'vitest';
import { fitItemSchema } from '../../src/infrastructure/agents/job-discovery/OpenAiJobFitEvaluator.js';

const validItem = {
  evidenceRef: 'web:abc',
  score: 72,
  decision: 'GOOD' as const,
  seniorityFit: 'mid' as const,
  sponsorshipSignal: 'UNKNOWN' as const,
  reasons: ['stack match'],
  mismatches: [],
  dimensions: {
    stack: 80,
    seniority: 70,
    roleShape: 65,
    preferences: 60,
  },
};

describe('fitItemSchema', () => {
  it('accepts a full item including dimensions', () => {
    expect(fitItemSchema.parse(validItem)).toEqual(validItem);
  });

  it('rejects when dimensions is omitted (OpenAI structured-output requirement)', () => {
    const { dimensions: _omit, ...withoutDimensions } = validItem;
    const result = fitItemSchema.safeParse(withoutDimensions);
    expect(result.success).toBe(false);
  });
});
