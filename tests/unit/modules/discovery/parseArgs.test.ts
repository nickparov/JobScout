import { describe, expect, it } from 'vitest';
import { parseArgs } from '../../../../src/modules/discovery/presentation/cli/parseArgs.js';

describe('parseArgs', () => {
  it('parses jobs:auto-apply --jobsnum', () => {
    const args = parseArgs([
      'node',
      'main.ts',
      'jobs:auto-apply',
      '--jobsnum',
      '12',
      '--no-throttle',
    ]);
    expect(args.command).toBe('jobs:auto-apply');
    expect(args.jobsNum).toBe(12);
    expect(args.noThrottle).toBe(true);
  });

  it('parses --jobsnum=N form', () => {
    const args = parseArgs(['node', 'main.ts', 'jobs:auto-apply', '--jobsnum=7']);
    expect(args.jobsNum).toBe(7);
  });
});
