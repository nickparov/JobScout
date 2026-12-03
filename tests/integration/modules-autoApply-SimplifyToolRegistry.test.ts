import { describe, expect, it } from 'vitest';
import { SimplifyToolRegistry } from '../../src/modules/autoApply/infrastructure/simplify/SimplifyToolRegistry.js';

describe('SimplifyToolRegistry', () => {
  it('maps live Simplify tool names to discovery and auto-apply operations', () => {
    const registry = new SimplifyToolRegistry();
    const ops = registry.resolve([
      { name: 'get_my_matches', description: 'Get personalized job matches' },
      { name: 'search_jobs', description: 'Search jobs by keyword' },
      { name: 'get_job', description: 'Read a public job' },
      { name: 'list_trackers', description: 'List tracker jobs' },
      { name: 'get_preferences', description: 'Read preferences' },
      { name: 'get_job_tracker_status', description: 'Tracker status' },
      { name: 'get_auto_apply_requirements', description: 'Requirements' },
      { name: 'get_auto_apply_credits', description: 'Credits' },
      { name: 'get_auto_apply_settings', description: 'Settings' },
      { name: 'list_resumes', description: 'Resumes' },
      { name: 'auto_apply_to_job', description: 'Submit Autopilot application' },
      { name: 'confirm_application_action', description: 'Confirm pending' },
    ]);

    expect(ops.getMatches).toBe('get_my_matches');
    expect(ops.searchJobs).toBe('search_jobs');
    expect(ops.getJobDetails).toBe('get_job');
    expect(ops.listTrackers).toBe('list_trackers');
    expect(ops.getPreferences).toBe('get_preferences');

    const auto = registry.listAutoApplyResolved();
    expect(auto.getMatches).toBe('get_my_matches');
    expect(auto.searchJobs).toBe('search_jobs');
    expect(auto.getTrackerStatus).toBe('get_job_tracker_status');
    expect(auto.getRequirements).toBe('get_auto_apply_requirements');
    expect(auto.getCredits).toBe('get_auto_apply_credits');
    expect(auto.getSettings).toBe('get_auto_apply_settings');
    expect(auto.listResumes).toBe('list_resumes');
    expect(auto.autoApply).toBe('auto_apply_to_job');
    expect(auto.confirmAction).toBe('confirm_application_action');
  });

  it('reports when discovery tools are unavailable', () => {
    const registry = new SimplifyToolRegistry();
    registry.resolve([{ name: 'auto_apply_to_job', description: 'Apply with Autopilot' }]);
    expect(() => registry.assertDiscoveryAvailable()).toThrow(/neither matches nor job search/i);
  });

  it('reports when auto-apply tools are unavailable', () => {
    const registry = new SimplifyToolRegistry();
    registry.resolve([{ name: 'get_my_matches', description: 'matches' }]);
    expect(() => registry.assertAutoApplyAvailable()).toThrow(/auto-apply tools missing/i);
  });
});
