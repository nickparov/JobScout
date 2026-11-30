import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const fitScoringSchema = z.object({
  primarySeniority: z.enum(['junior', 'mid', 'senior']),
  thresholds: z.object({
    STRONG: z.number().min(0).max(100),
    GOOD: z.number().min(0).max(100),
    WEAK: z.number().min(0).max(100),
  }),
  weights: z.object({
    stack: z.number(),
    seniority: z.number(),
    roleShape: z.number(),
    preferences: z.number(),
  }),
  preferredStacks: z.array(z.string()),
  preferredRoleShapes: z.array(z.string()),
  discouragedRoleShapes: z.array(z.string()),
  seniorityHints: z.object({
    junior: z.array(z.string()),
    mid: z.array(z.string()),
    senior: z.array(z.string()),
  }),
  disqualifiers: z.object({
    explicitNoSponsorshipForcesSkip: z.boolean(),
  }),
  notes: z.array(z.string()).optional(),
});

export type AgentFitScoringConfig = z.infer<typeof fitScoringSchema>;

const DEFAULT_PATH = './config/agentFitScoring.json';

export function loadAgentFitScoring(
  filePath: string = process.env.AGENT_FIT_SCORING_PATH ?? DEFAULT_PATH
): AgentFitScoringConfig {
  const absolute = resolve(filePath);
  const raw = JSON.parse(readFileSync(absolute, 'utf8')) as unknown;
  return fitScoringSchema.parse(raw);
}
