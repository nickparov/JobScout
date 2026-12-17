import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LlmBatchRepairStep } from '../../../../src/modules/imports/application/services/postImport/LlmBatchRepairStep.js';
import { PostImportJobRepairService } from '../../../../src/modules/imports/application/services/postImport/PostImportJobRepairService.js';
import { ImportJobsFromJsonFile } from '../../../../src/modules/imports/application/use-cases/ImportJobsFromJsonFile.js';
import { InMemoryJobRepository } from '../../../../src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.js';
import { InMemoryJsonImportUploadStore } from '../../../../src/modules/imports/infrastructure/persistence/InMemoryJsonImportUploadStore.js';
import type { ILlmObjectGenerator } from '../../../../src/platform/llm/application/ports/ILlmObjectGenerator.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import { JobStatus } from '../../../../src/platform/job-kernel/domain/enums/JobStatus.js';

function writeJobs(jobs: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), 'jobscout-import-jobs-'));
  const path = join(dir, 'jobs.json');
  writeFileSync(path, JSON.stringify(jobs), 'utf8');
  return path;
}

function expectedExternalId(applicationUrl: string): string {
  return createHash('sha256').update(applicationUrl).digest('hex').slice(0, 32);
}

describe('ImportJobsFromJsonFile', () => {
  it('inserts job objects as EXTERNAL with hashed externalId and PENDING status', async () => {
    const destination = 'https://boards.greenhouse.io/acme/jobs/1';
    const wrapped = `https://www.linkedin.com/safety/go/?url=${encodeURIComponent(destination)}`;
    const otherUrl = 'https://jobs.lever.co/beta/designer';
    const path = writeJobs([
      {
        source: 'GREENHOUSE',
        externalId: 'gh-1',
        title: 'Software Engineer',
        company: 'Acme',
        applicationUrl: wrapped,
        location: 'Remote',
        workplaceType: 'REMOTE',
      },
      {
        source: 'LEVER',
        externalId: 'lv-1',
        title: 'Designer',
        company: 'Beta',
        applicationUrl: otherUrl,
      },
      { title: 'Missing URL', company: 'X' },
      'not-an-object',
    ]);

    const repo = new InMemoryJobRepository();
    const result = await new ImportJobsFromJsonFile(repo).execute({ filePath: path });

    expect(result).toEqual({
      read: 4,
      invalid: 2,
      repaired: 0,
      duplicates: 0,
      unique: 2,
      inserted: 2,
      rediscovered: 0,
    });

    const jobs = await repo.listAll();
    expect(jobs).toHaveLength(2);
    expect(jobs.every((j) => j.source === JobSource.EXTERNAL)).toBe(true);
    expect(jobs.every((j) => j.status === JobStatus.PENDING)).toBe(true);

    const engineer = jobs.find((j) => j.title === 'Software Engineer');
    expect(engineer?.applicationUrl).toBe(destination);
    expect(engineer?.externalId).toBe(expectedExternalId(destination));

    const designer = jobs.find((j) => j.title === 'Designer');
    expect(designer?.applicationUrl).toBe(otherUrl);
    expect(designer?.externalId).toBe(expectedExternalId(otherUrl));
  });

  it('merges LLM-repaired entries with initially passed jobs', async () => {
    const goodUrl = 'https://example.com/good';
    const fixableUrl = 'https://example.com/fixable';
    const path = writeJobs([
      {
        title: 'Good',
        company: 'Acme',
        applicationUrl: goodUrl,
      },
      {
        title: 'Fixable',
        company: 'Acme',
        applicationUrl: fixableUrl,
        sponsorshipStatus: 'AVAILABLE',
      },
      {
        title: 'Broken',
        company: 'Acme',
      },
    ]);

    const llm = {
      async generateObject() {
        return {
          object: {
            fixed: [
              {
                index: 2,
                entry: {
                  title: 'Fixable',
                  company: 'Acme',
                  applicationUrl: fixableUrl,
                  sponsorshipStatus: 'SUPPORTED',
                },
              },
            ],
          },
        };
      },
    } as unknown as ILlmObjectGenerator;

    const repo = new InMemoryJobRepository();
    const repair = new PostImportJobRepairService([new LlmBatchRepairStep(llm)]);
    const result = await new ImportJobsFromJsonFile(repo, repair).execute({ filePath: path });

    expect(result.repaired).toBe(1);
    expect(result.invalid).toBe(1);
    expect(result.unique).toBe(2);
    expect(result.inserted).toBe(2);

    const jobs = await repo.listAll();
    expect(jobs.map((j) => j.title).sort()).toEqual(['Fixable', 'Good']);
    expect(jobs.find((j) => j.title === 'Fixable')?.sponsorshipStatus).toBe('SUPPORTED');
  });

  it('counts in-file duplicates without persisting them', async () => {
    const url = 'https://jobs.ashbyhq.com/acme/same';
    const path = writeJobs([
      {
        source: 'ASHBY',
        externalId: 'file-a',
        title: 'One',
        company: 'Acme',
        applicationUrl: url,
      },
      {
        source: 'GREENHOUSE',
        externalId: 'file-b',
        title: 'Two',
        company: 'Other',
        applicationUrl: url,
      },
    ]);

    const repo = new InMemoryJobRepository();
    const result = await new ImportJobsFromJsonFile(repo).execute({ filePath: path });

    expect(result.duplicates).toBe(1);
    expect(result.unique).toBe(1);
    expect(result.inserted).toBe(1);
    expect(result.repaired).toBe(0);
    expect(await repo.listAll()).toHaveLength(1);
  });

  it('rediscovers on second import without duplicating rows', async () => {
    const path = writeJobs([
      {
        source: 'WEB',
        externalId: 'ext-1',
        title: 'Backend',
        company: 'Gamma',
        applicationUrl: 'https://jobs.example.com/backend',
      },
    ]);
    const repo = new InMemoryJobRepository();
    const useCase = new ImportJobsFromJsonFile(repo);

    const first = await useCase.execute({ filePath: path });
    const second = await useCase.execute({ filePath: path });

    expect(first.inserted).toBe(1);
    expect(second.inserted).toBe(0);
    expect(second.rediscovered).toBe(1);
    expect(await repo.listAll()).toHaveLength(1);
  });

  it('rejects non-array JSON', async () => {
    const path = writeJobs({ jobs: [] });
    const repo = new InMemoryJobRepository();
    await expect(
      new ImportJobsFromJsonFile(repo).execute({ filePath: path })
    ).rejects.toThrow(/JSON array/);
  });

  it('imports from content string without a file path', async () => {
    const repo = new InMemoryJobRepository();
    const result = await new ImportJobsFromJsonFile(repo).execute({
      content: JSON.stringify([
        {
          title: 'From content',
          company: 'Delta',
          applicationUrl: 'https://jobs.example.com/from-content',
        },
      ]),
    });
    expect(result.inserted).toBe(1);
    expect(result.unique).toBe(1);
    expect(result.repaired).toBe(0);
    const jobs = await repo.listAll();
    expect(jobs[0]?.source).toBe(JobSource.EXTERNAL);
  });

  it('records upload history with custom content label', async () => {
    const repo = new InMemoryJobRepository();
    const uploads = new InMemoryJsonImportUploadStore();
    const result = await new ImportJobsFromJsonFile(
      repo,
      new PostImportJobRepairService(),
      uploads
    ).execute({
      content: JSON.stringify([
        {
          title: 'Labeled',
          company: 'Acme',
          applicationUrl: 'https://example.com/labeled',
        },
      ]),
      label: 'json-body',
    });

    expect(result.uploadId).toBeTruthy();
    const detail = await uploads.getUploadWithEvents(result.uploadId!);
    expect(detail?.label).toBe('json-body');
    expect(detail?.status).toBe('completed');
    expect(detail?.counters.inserted).toBe(1);
  });

  it('rejects when both or neither filePath and content are provided', async () => {
    const repo = new InMemoryJobRepository();
    await expect(new ImportJobsFromJsonFile(repo).execute({})).rejects.toThrow(/exactly one/);
    await expect(
      new ImportJobsFromJsonFile(repo).execute({
        filePath: '/tmp/x.json',
        content: '[]',
      })
    ).rejects.toThrow(/exactly one/);
  });

  it('records an upload timeline when an upload store is provided', async () => {
    const path = writeJobs([
      {
        title: 'Good',
        company: 'Acme',
        applicationUrl: 'https://example.com/good',
      },
      { title: 'Broken', company: 'Acme' },
    ]);
    const repo = new InMemoryJobRepository();
    const uploads = new InMemoryJsonImportUploadStore();
    const result = await new ImportJobsFromJsonFile(
      repo,
      new PostImportJobRepairService(),
      uploads
    ).execute({ filePath: path });

    expect(result.uploadId).toBeTruthy();
    const detail = await uploads.getUploadWithEvents(result.uploadId!);
    expect(detail?.status).toBe('completed');
    expect(detail?.counters.invalid).toBe(1);
    expect(detail?.events.some((e) => e.eventType === 'started')).toBe(true);
    expect(detail?.events.some((e) => e.eventType === 'entry_invalid')).toBe(true);
    expect(detail?.events.some((e) => e.eventType === 'finished')).toBe(true);
  });
});
