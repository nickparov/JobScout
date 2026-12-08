import { describe, expect, it, vi } from 'vitest';
import { LlmBatchRepairStep } from '../../../../src/modules/jobs/application/services/postImport/LlmBatchRepairStep.js';
import { PostImportJobRepairService } from '../../../../src/modules/jobs/application/services/postImport/PostImportJobRepairService.js';
import type {
  ImproperImportEntry,
  PostImportPipelineStep,
  PostImportRepairContext,
} from '../../../../src/modules/jobs/application/services/postImport/types.js';
import type { ILlmObjectGenerator } from '../../../../src/platform/llm/application/ports/ILlmObjectGenerator.js';
import { JobSource } from '../../../../src/platform/job-kernel/domain/enums/JobSource.js';

function improper(partial: Partial<ImproperImportEntry> & { index: number }): ImproperImportEntry {
  return {
    reason: 'invalid',
    raw: {},
    ...partial,
  };
}

describe('PostImportJobRepairService', () => {
  it('leaves improper unchanged when pipeline has no steps', async () => {
    const entries = [improper({ index: 1, reason: 'missing required field: title' })];
    const result = await new PostImportJobRepairService().execute(entries);
    expect(result.repaired).toEqual([]);
    expect(result.improper).toEqual(entries);
  });

  it('runs pipeline steps in order', async () => {
    const order: string[] = [];
    const stepA: PostImportPipelineStep = {
      name: 'a',
      async execute(ctx) {
        order.push('a');
        return ctx;
      },
    };
    const stepB: PostImportPipelineStep = {
      name: 'b',
      async execute(ctx: PostImportRepairContext) {
        order.push('b');
        return {
          improper: [],
          repaired: [
            ...ctx.repaired,
            {
              source: JobSource.EXTERNAL,
              externalId: 'x',
              title: 'T',
              company: 'C',
              applicationUrl: 'https://example.com/a',
            },
          ],
        };
      },
    };

    const result = await new PostImportJobRepairService([stepA, stepB]).execute([
      improper({ index: 1 }),
    ]);
    expect(order).toEqual(['a', 'b']);
    expect(result.repaired).toHaveLength(1);
    expect(result.improper).toEqual([]);
  });
});

describe('LlmBatchRepairStep', () => {
  it('chunks at 30 and reparses fixed entries', async () => {
    const generateObject = vi.fn(async ({ prompt }: { prompt: string }) => {
      const match = prompt.match(/Input JSON:\n([\s\S]+)$/);
      const batch = JSON.parse(match?.[1] ?? '[]') as Array<{ index: number }>;
      return {
        object: {
          fixed: batch.map((row) => ({
            index: row.index,
            entry: {
              title: `Title ${row.index}`,
              company: 'Acme',
              applicationUrl: `https://example.com/jobs/${row.index}`,
              sponsorshipStatus: 'SUPPORTED',
            },
          })),
        },
      };
    });

    const llm = { generateObject } as unknown as ILlmObjectGenerator;
    const step = new LlmBatchRepairStep(llm, 30);

    const entries: ImproperImportEntry[] = Array.from({ length: 31 }, (_, i) =>
      improper({
        index: i + 1,
        reason: 'invalid sponsorshipStatus: "AVAILABLE"',
        raw: {
          title: `Title ${i + 1}`,
          company: 'Acme',
          applicationUrl: `https://example.com/jobs/${i + 1}`,
          sponsorshipStatus: 'AVAILABLE',
        },
      })
    );

    const result = await step.execute({ improper: entries, repaired: [] });

    expect(generateObject).toHaveBeenCalledTimes(2);
    expect(result.repaired).toHaveLength(31);
    expect(result.improper).toEqual([]);
    expect(result.repaired[0]?.source).toBe(JobSource.EXTERNAL);
  });

  it('keeps omitted or still-invalid rows in improper', async () => {
    const llm = {
      async generateObject() {
        return {
          object: {
            fixed: [
              {
                index: 1,
                entry: {
                  title: 'Ok',
                  company: 'Acme',
                  applicationUrl: 'https://example.com/ok',
                  sponsorshipStatus: 'SUPPORTED',
                },
              },
              {
                index: 2,
                entry: { title: 'Still bad', company: 'Acme' },
              },
            ],
          },
        };
      },
    } as unknown as ILlmObjectGenerator;

    const result = await new LlmBatchRepairStep(llm).execute({
      improper: [
        improper({
          index: 1,
          reason: 'invalid sponsorshipStatus',
          raw: {
            title: 'Ok',
            company: 'Acme',
            applicationUrl: 'https://example.com/ok',
            sponsorshipStatus: 'AVAILABLE',
          },
        }),
        improper({
          index: 2,
          reason: 'missing required field: applicationUrl',
          raw: { title: 'Still bad', company: 'Acme' },
        }),
        improper({
          index: 3,
          reason: 'entry must be an object',
          raw: 'nope',
        }),
      ],
      repaired: [],
    });

    expect(result.repaired).toHaveLength(1);
    expect(result.repaired[0]?.title).toBe('Ok');
    expect(result.improper.map((e) => e.index)).toEqual([2, 3]);
  });

  it('leaves the batch improper when generateObject throws', async () => {
    const llm = {
      async generateObject() {
        throw new Error('boom');
      },
    } as unknown as ILlmObjectGenerator;
    const entries = [improper({ index: 1, reason: 'invalid workplaceType' })];
    const result = await new LlmBatchRepairStep(llm).execute({
      improper: entries,
      repaired: [],
    });
    expect(result.repaired).toEqual([]);
    expect(result.improper).toEqual(entries);
  });
});
