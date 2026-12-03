import type { McpToolDefinition } from '../../application/ports/IMcpClient.js';
import { DiscoveryError } from '../../../discovery/domain/errors/DiscoveryError.js';
import { DiscoveryErrorCode } from '../../../discovery/domain/enums/DiscoveryErrorCode.js';
import { logger } from '../../../../platform/logging/logger.js';

/** Legacy discovery tool mapping (kept for unused discovery adapter / tests). */
export interface SimplifyDiscoveryOperations {
  getMatches?: string;
  searchJobs?: string;
  getJobDetails?: string;
  listTrackers?: string;
  getPreferences?: string;
}

/** Live Autopilot / jobs:auto-apply tools. */
export interface SimplifyAutoApplyOperations {
  getMatches?: string;
  /** Optional; used as Autopilot fallback after matches exhaust. */
  searchJobs?: string;
  getTrackerStatus?: string;
  getRequirements?: string;
  getCredits?: string;
  getSettings?: string;
  listResumes?: string;
  autoApply?: string;
  confirmAction?: string;
}

const LIVE_DISCOVERY_TOOLS = {
  getMatches: 'get_my_matches',
  searchJobs: 'search_jobs',
  getJobDetails: 'get_job',
  listTrackers: 'list_trackers',
  getPreferences: 'get_preferences',
} as const;

const LIVE_AUTO_APPLY_TOOLS = {
  getMatches: 'get_my_matches',
  searchJobs: 'search_jobs',
  getTrackerStatus: 'get_job_tracker_status',
  getRequirements: 'get_auto_apply_requirements',
  getCredits: 'get_auto_apply_credits',
  getSettings: 'get_auto_apply_settings',
  listResumes: 'list_resumes',
  autoApply: 'auto_apply_to_job',
  confirmAction: 'confirm_application_action',
} as const;

export class SimplifyToolRegistry {
  private discoveryOperations: SimplifyDiscoveryOperations = {};
  private autoApplyOperations: SimplifyAutoApplyOperations = {};
  private tools: McpToolDefinition[] = [];
  private resolved = false;

  resolve(tools: McpToolDefinition[]): SimplifyDiscoveryOperations {
    this.tools = tools;
    const byName = new Map(tools.map((tool) => [tool.name, tool]));

    const pick = (name: string): string | undefined =>
      byName.has(name) ? name : undefined;

    this.discoveryOperations = {
      ...(pick(LIVE_DISCOVERY_TOOLS.getMatches)
        ? { getMatches: LIVE_DISCOVERY_TOOLS.getMatches }
        : {}),
      ...(pick(LIVE_DISCOVERY_TOOLS.searchJobs)
        ? { searchJobs: LIVE_DISCOVERY_TOOLS.searchJobs }
        : {}),
      ...(pick(LIVE_DISCOVERY_TOOLS.getJobDetails)
        ? { getJobDetails: LIVE_DISCOVERY_TOOLS.getJobDetails }
        : {}),
      ...(pick(LIVE_DISCOVERY_TOOLS.listTrackers)
        ? { listTrackers: LIVE_DISCOVERY_TOOLS.listTrackers }
        : {}),
      ...(pick(LIVE_DISCOVERY_TOOLS.getPreferences)
        ? { getPreferences: LIVE_DISCOVERY_TOOLS.getPreferences }
        : {}),
    };

    this.autoApplyOperations = {
      ...(pick(LIVE_AUTO_APPLY_TOOLS.getMatches)
        ? { getMatches: LIVE_AUTO_APPLY_TOOLS.getMatches }
        : {}),
      ...(pick(LIVE_AUTO_APPLY_TOOLS.searchJobs)
        ? { searchJobs: LIVE_AUTO_APPLY_TOOLS.searchJobs }
        : {}),
      ...(pick(LIVE_AUTO_APPLY_TOOLS.getTrackerStatus)
        ? { getTrackerStatus: LIVE_AUTO_APPLY_TOOLS.getTrackerStatus }
        : {}),
      ...(pick(LIVE_AUTO_APPLY_TOOLS.getRequirements)
        ? { getRequirements: LIVE_AUTO_APPLY_TOOLS.getRequirements }
        : {}),
      ...(pick(LIVE_AUTO_APPLY_TOOLS.getCredits)
        ? { getCredits: LIVE_AUTO_APPLY_TOOLS.getCredits }
        : {}),
      ...(pick(LIVE_AUTO_APPLY_TOOLS.getSettings)
        ? { getSettings: LIVE_AUTO_APPLY_TOOLS.getSettings }
        : {}),
      ...(pick(LIVE_AUTO_APPLY_TOOLS.listResumes)
        ? { listResumes: LIVE_AUTO_APPLY_TOOLS.listResumes }
        : {}),
      ...(pick(LIVE_AUTO_APPLY_TOOLS.autoApply)
        ? { autoApply: LIVE_AUTO_APPLY_TOOLS.autoApply }
        : {}),
      ...(pick(LIVE_AUTO_APPLY_TOOLS.confirmAction)
        ? { confirmAction: LIVE_AUTO_APPLY_TOOLS.confirmAction }
        : {}),
    };

    this.resolved = true;
    logger.info(
      {
        discovery: this.discoveryOperations,
        autoApply: this.autoApplyOperations,
      },
      'Resolved Simplify MCP operations'
    );
    return this.discoveryOperations;
  }

  getOperations(): SimplifyDiscoveryOperations {
    this.assertResolved();
    return this.discoveryOperations;
  }

  getAutoApplyOperations(): SimplifyAutoApplyOperations {
    this.assertResolved();
    return this.autoApplyOperations;
  }

  getTool(name: string): McpToolDefinition | undefined {
    return this.tools.find((tool) => tool.name === name);
  }

  listResolved(): SimplifyDiscoveryOperations {
    return { ...this.getOperations() };
  }

  listAutoApplyResolved(): SimplifyAutoApplyOperations {
    return { ...this.getAutoApplyOperations() };
  }

  assertDiscoveryAvailable(): void {
    const ops = this.getOperations();
    if (!ops.getMatches && !ops.searchJobs) {
      throw new DiscoveryError(
        DiscoveryErrorCode.TOOL_NOT_AVAILABLE,
        'Simplify MCP exposes neither matches nor job search tools'
      );
    }
  }

  assertAutoApplyAvailable(): void {
    const ops = this.getAutoApplyOperations();
    const missing: string[] = [];
    if (!ops.getMatches) missing.push('get_my_matches');
    if (!ops.getRequirements) missing.push('get_auto_apply_requirements');
    if (!ops.getCredits) missing.push('get_auto_apply_credits');
    if (!ops.getSettings) missing.push('get_auto_apply_settings');
    if (!ops.listResumes) missing.push('list_resumes');
    if (!ops.autoApply) missing.push('auto_apply_to_job');
    if (missing.length > 0) {
      throw new DiscoveryError(
        DiscoveryErrorCode.TOOL_NOT_AVAILABLE,
        `Simplify MCP auto-apply tools missing: ${missing.join(', ')}`
      );
    }
  }

  private assertResolved(): void {
    if (!this.resolved) {
      throw new DiscoveryError(
        DiscoveryErrorCode.TOOL_NOT_AVAILABLE,
        'Simplify tool registry has not been resolved yet'
      );
    }
  }
}
