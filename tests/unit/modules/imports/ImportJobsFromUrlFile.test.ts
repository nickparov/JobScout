import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ImportJobsFromUrlFile } from '../../../../src/modules/imports/application/use-cases/ImportJobsFromUrlFile.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';

function writeUrls(urls: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), 'jobscout-import-'));
  const path = join(dir, 'urls.json');
  writeFileSync(path, JSON.stringify(urls), 'utf8');
  return path;
}

describe('ImportJobsFromUrlFile', () => {
  it('inserts unique normalized URLs as EXTERNAL PENDING jobs', async () => {
    const destination = 'https://example.com/apply/1';
    const wrapped = `https://www.linkedin.com/safety/go/?url=${encodeURIComponent(destination)}`;
    const path = writeUrls([
      wrapped,
      destination,
      'https://stripe.com/careers/apply/software-engineer/1',
      42,
      'not-a-url',
    ]);

    const repo = new InMemoryJobRepository();
    const result = await new ImportJobsFromUrlFile(repo).execute({ filePath: path });

    expect(result).toEqual({
      read: 5,
      invalid: 2,
      unique: 2,
      inserted: 2,
      rediscovered: 0,
    });

    const jobs = await repo.listAll();
    expect(jobs).toHaveLength(2);
    expect(jobs.every((j) => j.source === JobSource.EXTERNAL)).toBe(true);
    expect(jobs.every((j) => j.status === JobStatus.PENDING)).toBe(true);
    expect(jobs.map((j) => j.applicationUrl).sort()).toEqual([
      destination,
      'https://stripe.com/careers/apply/software-engineer/1',
    ]);
  });

  it('rediscovers on second import without duplicating rows', async () => {
    const path = writeUrls(['https://jobs.example.com/a']);
    const repo = new InMemoryJobRepository();
    const useCase = new ImportJobsFromUrlFile(repo);

    const first = await useCase.execute({ filePath: path });
    const second = await useCase.execute({ filePath: path });

    expect(first.inserted).toBe(1);
    expect(second.inserted).toBe(0);
    expect(second.rediscovered).toBe(1);
    expect(await repo.listAll()).toHaveLength(1);
  });

  it('rejects non-array JSON', async () => {
    const path = writeUrls({ urls: ['https://example.com'] });
    const repo = new InMemoryJobRepository();
    await expect(
      new ImportJobsFromUrlFile(repo).execute({ filePath: path })
    ).rejects.toThrow(/JSON array/);
  });

  it('imports from content string without a file path', async () => {
    const repo = new InMemoryJobRepository();
    const result = await new ImportJobsFromUrlFile(repo).execute({
      content: JSON.stringify(['https://jobs.example.com/from-content']),
    });
    expect(result.inserted).toBe(1);
    expect(result.unique).toBe(1);
    const jobs = await repo.listAll();
    expect(jobs[0]?.applicationUrl).toBe('https://jobs.example.com/from-content');
  });

  it('rejects when both or neither filePath and content are provided', async () => {
    const repo = new InMemoryJobRepository();
    await expect(new ImportJobsFromUrlFile(repo).execute({})).rejects.toThrow(
      /exactly one/
    );
    await expect(
      new ImportJobsFromUrlFile(repo).execute({
        filePath: '/tmp/x.json',
        content: '[]',
      })
    ).rejects.toThrow(/exactly one/);
  });
});
