import type { AutoApplySearchCriteria } from '../domain/types/AutoApplySearchCriteria.js';
import { loadEnvironment } from '../../../platform/config/environment.js';

const env = loadEnvironment();

/**
 * Autopilot (`jobs:auto-apply`) criteria.
 * Independent of discovery `jobSearch.config`.
 *
 * When `workplaceTypes` includes `HYBRID`, search pins `location`.
 * Use `REMOTE` only for US remote search (no location pin).
 */
export const autoApplySearchConfig: AutoApplySearchCriteria = {
  keywords: [
    'Frontend Engineer',
    'Frontend Software Engineer',
    'Senior Frontend Engineer',
    'Full Stack Engineer',
    'Full Stack Software Engineer',
    'React Developer',
    'React Engineer',
    'JavaScript Engineer',
    'TypeScript Engineer',
    'Lead Frontend Engineer',
    'Software Engineer',
    'Senior Software Engineer',
  ],

  location: 'Chicago, IL',

  workplaceTypes: ['REMOTE', 'HYBRID'],

  includeKeywordSearch: true,
  excludePreviouslyApplied: true,

  mcpMinDelayMs: env.MCP_MIN_DELAY_MS,
  mcpMaxDelayMs: env.MCP_MAX_DELAY_MS,
};
