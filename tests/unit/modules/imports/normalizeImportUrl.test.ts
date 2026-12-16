import { describe, expect, it } from 'vitest';
import {
  companyFromApplicationUrl,
  normalizeImportUrl,
} from '../../../../src/modules/imports/application/util/normalizeImportUrl.js';

describe('normalizeImportUrl', () => {
  it('unwraps LinkedIn safety/go to the nested destination', () => {
    const destination =
      'https://www.bestjobtool.com/job-description/usg-3226889678?sjt=Full+Stack+Developer&src=LinkedIn';
    const wrapped = `https://www.linkedin.com/safety/go/?url=${encodeURIComponent(destination)}&urlhash=saYA`;
    const result = normalizeImportUrl(wrapped);
    expect(result).not.toBeNull();
    expect(result!.unwrapped).toBe(true);
    expect(result!.applicationUrl).toBe(destination);
    expect(result!.sourceUrl).toBe(wrapped);
  });

  it('passes through direct https URLs', () => {
    const url = 'https://job-boards.greenhouse.io/embed/job_app?for=canonical&token=6222476';
    const result = normalizeImportUrl(url);
    expect(result).toEqual({
      applicationUrl: url,
      unwrapped: false,
    });
  });

  it('returns null for invalid or non-http values', () => {
    expect(normalizeImportUrl('')).toBeNull();
    expect(normalizeImportUrl('not a url')).toBeNull();
    expect(normalizeImportUrl('ftp://example.com/job')).toBeNull();
  });

  it('returns null when LinkedIn wrapper has no url param', () => {
    expect(normalizeImportUrl('https://www.linkedin.com/safety/go/?urlhash=x')).toBeNull();
  });
});

describe('companyFromApplicationUrl', () => {
  it('strips www and returns hostname', () => {
    expect(companyFromApplicationUrl('https://www.ashbyhq.com/x')).toBe('ashbyhq.com');
    expect(companyFromApplicationUrl('https://jobs.ashbyhq.com/x')).toBe('jobs.ashbyhq.com');
  });
});
