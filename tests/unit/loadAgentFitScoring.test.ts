import { describe, expect, it } from 'vitest';
import { loadAgentFitScoring } from '../../src/config/loadAgentFitScoring.js';

describe('loadAgentFitScoring', () => {
  it('loads and validates config/agentFitScoring.json', () => {
    const config = loadAgentFitScoring('./config/agentFitScoring.json');
    expect(config.primarySeniority).toBe('mid');
    expect(config.thresholds.GOOD).toBeLessThanOrEqual(config.thresholds.STRONG);
    expect(config.disqualifiers.explicitNoSponsorshipForcesSkip).toBe(true);
    expect(config.preferredStacks.length).toBeGreaterThan(0);
  });
});
