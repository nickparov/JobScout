import { z } from 'zod';
import type { ILlmObjectGenerator } from '../../../../../platform/llm/application/ports/ILlmObjectGenerator.js';
import { logger } from '../../../../../platform/logging/logger.js';
import { parseJobImportEntry } from '../../util/parseJobImportEntry.js';
import type {
  ImproperImportEntry,
  PostImportPipelineStep,
  PostImportRepairContext,
} from './types.js';

export const LLM_BATCH_REPAIR_MAX = 30;

const repairBatchSchema = z.object({
  fixed: z.array(
    z.object({
      index: z.number().int(),
      entry: z.record(z.string(), z.unknown()),
    })
  ),
});

const SYSTEM_PROMPT = `You repair JobScout JSON job-import records that failed schema validation.

Allowed job object fields:
- required: title (string), company (string), applicationUrl (http/https URL string)
- optional: employerRequisitionId, location, employmentType, salaryCurrency, sourceUrl (strings)
- optional enums:
  - workplaceType: REMOTE | HYBRID | ONSITE
  - sponsorshipStatus: SUPPORTED | NOT_SUPPORTED | UNKNOWN
  - applicationDestination: direct | redirect | listing
- optional numbers: salaryMin, salaryMax (finite JSON numbers)
- optional postedAt: ISO-8601 date string

Rules:
- Only fix obvious field/value mismatches: wrong enum labels, misspellings, casing, type coercions that preserve meaning (e.g. AVAILABLE → SUPPORTED for sponsorshipStatus).
- Prefer omitting invalid optional fields over inventing replacements.
- Never invent missing required facts (title, company, applicationUrl) or other non-existent data.
- If a record is completely off-schema or cannot be fixed without inventing data, omit it from "fixed".
- Return only rows you corrected. Keep each fixed.entry as a plain job object (no system fields like id/status/source/externalId).
- Preserve the original index for each fixed row.`;

function chunkEntries<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/** Batched structured LLM repair of improper import entries (max 30 per call). */
export class LlmBatchRepairStep implements PostImportPipelineStep {
  readonly name = 'llm-batch-repair';

  constructor(
    private readonly llm: ILlmObjectGenerator,
    private readonly batchSize = LLM_BATCH_REPAIR_MAX
  ) {}

  async execute(ctx: PostImportRepairContext): Promise<PostImportRepairContext> {
    if (ctx.improper.length === 0) return ctx;

    const repaired = [...ctx.repaired];
    const remainingByIndex = new Map<number, ImproperImportEntry>(
      ctx.improper.map((entry) => [entry.index, entry])
    );

    for (const batch of chunkEntries(ctx.improper, this.batchSize)) {
      try {
        const { object } = await this.llm.generateObject({
          system: SYSTEM_PROMPT,
          schema: repairBatchSchema,
          schemaName: 'JobImportRepairBatch',
          schemaDescription:
            'Corrected job import objects only; omit unfixable rows from fixed.',
          prompt: [
            'Repair these invalid job import entries when possible.',
            'Input JSON:',
            JSON.stringify(
              batch.map((item) => ({
                index: item.index,
                reason: item.reason,
                entry: item.raw,
              }))
            ),
          ].join('\n'),
        });

        for (const fixed of object.fixed) {
          const parsed = parseJobImportEntry(fixed.entry);
          if (!parsed.ok) {
            logger.warn(
              { index: fixed.index, reason: parsed.reason },
              'LLM repaired import entry still invalid'
            );
            continue;
          }
          if (!remainingByIndex.has(fixed.index)) continue;
          remainingByIndex.delete(fixed.index);
          repaired.push(parsed.job);
          logger.info(
            {
              index: fixed.index,
              title: parsed.job.title,
              company: parsed.job.company,
              applicationUrl: parsed.job.applicationUrl,
            },
            'JSON job import entry repaired'
          );
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(
          { err: message, batchSize: batch.length },
          'LLM batch import repair failed; leaving batch improper'
        );
      }
    }

    return {
      improper: [...remainingByIndex.values()].sort((a, b) => a.index - b.index),
      repaired,
    };
  }
}
