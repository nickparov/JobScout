import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveImportRawJson } from '../../../../src/modules/imports/application/util/resolveImportRawJson.js';

describe('resolveImportRawJson', () => {
  it('uses default label upload for content without label', async () => {
    const result = await resolveImportRawJson({ content: '[]' });
    expect(result).toEqual({ raw: '[]', label: 'upload' });
  });

  it('uses provided label for content', async () => {
    const result = await resolveImportRawJson({
      content: '[{"title":"A"}]',
      label: 'json-body',
    });
    expect(result).toEqual({
      raw: '[{"title":"A"}]',
      label: 'json-body',
    });
  });

  it('trims label and falls back when blank', async () => {
    expect(
      await resolveImportRawJson({ content: '[]', label: '  json-body  ' })
    ).toEqual({ raw: '[]', label: 'json-body' });
    expect(await resolveImportRawJson({ content: '[]', label: '   ' })).toEqual({
      raw: '[]',
      label: 'upload',
    });
  });

  it('uses filePath as label when reading from disk', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'jobscout-resolve-json-'));
    const filePath = join(dir, 'jobs.json');
    writeFileSync(filePath, '[1]', 'utf8');
    const result = await resolveImportRawJson({ filePath });
    expect(result).toEqual({ raw: '[1]', label: filePath });
  });
});
