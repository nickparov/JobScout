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
    'Senior Full Stack Engineer',
    'Senior Full Stack Software Engineer',
    'Full Stack Engineer',
    'Full Stack Software Engineer',
    'Senior Software Engineer',
    'Software Engineer',
    'Senior Frontend Engineer',
    'Frontend Engineer',
    'Node.js Engineer',
    'TypeScript Engineer',
    'React Engineer',
    'Lead Full Stack Engineer',
  ],

  location: 'Chicago, IL',

  workplaceTypes: ['REMOTE', 'HYBRID'],

  includeKeywordSearch: true,
  excludePreviouslyApplied: true,

  mcpMinDelayMs: env.MCP_MIN_DELAY_MS,
  mcpMaxDelayMs: env.MCP_MAX_DELAY_MS,
};
