import { z } from 'zod';
import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import type { ILlmObjectGenerator } from '../../../../../platform/llm/application/ports/ILlmObjectGenerator.js';
import { logger } from '../../../../../platform/logging/logger.js';
import { parseJobImportEntry } from '../../util/parseJobImportEntry.js';
import type {
  ImproperImportEntry,
  PostImportPipelineStep,
  PostImportRepairContext,
} from './types.js';

export const LLM_BATCH_REPAIR_MAX = 30;

const LOG_PREFIX = '[ LlmBatchRepairStep ]';

/**
 * OpenAI wire form of importable DiscoveredJob fields.
 * Every property is required (OpenAI structured-output rule); unused optionals are null.
 * `source` / `externalId` are assigned by parseJobImportEntry, not the model.
 */
const discoveredJobWireSchema = z.object({
  title: z.string(),
  company: z.string(),
  applicationUrl: z.string(),
  employerRequisitionId: z.string().nullable(),
  location: z.string().nullable(),
  workplaceType: z.enum(['REMOTE', 'HYBRID', 'ONSITE']).nullable(),
  employmentType: z.string().nullable(),
  salaryMin: z.number().nullable(),
  salaryMax: z.number().nullable(),
  salaryCurrency: z.string().nullable(),
  sponsorshipStatus: z.enum(['SUPPORTED', 'NOT_SUPPORTED', 'UNKNOWN']).nullable(),
  sourceUrl: z.string().nullable(),
  applicationDestination: z.enum(['direct', 'redirect', 'listing']).nullable(),
  postedAt: z.string().nullable(),
});

type DiscoveredJobWire = z.infer<typeof discoveredJobWireSchema>;

const repairBatchSchema = z.object({
  fixed: z.array(
    z.object({
      index: z.number().int(),
      entry: discoveredJobWireSchema,
    })
  ),
});

const SYSTEM_PROMPT = `You repair JobScout JSON job-import records that failed schema validation.

Each fixed.entry must match the importable DiscoveredJob field set:
- required: title (string), company (string), applicationUrl (http/https URL string)
- optional (JSON null when unused — do not omit keys):
  - employerRequisitionId, location, employmentType, salaryCurrency, sourceUrl (strings or null)
  - workplaceType: REMOTE | HYBRID | ONSITE | null
  - sponsorshipStatus: SUPPORTED | NOT_SUPPORTED | UNKNOWN | null
  - applicationDestination: direct | redirect | listing | null
  - salaryMin, salaryMax (finite numbers or null)
  - postedAt (ISO-8601 string or null)
- Do not include system fields: id, status, source, externalId, discoveredAt, updatedAt, alreadyApplied.

Rules:
- Only fix obvious field/value mismatches: wrong enum labels, misspellings, casing, type coercions that preserve meaning (e.g. AVAILABLE → SUPPORTED for sponsorshipStatus).
- Prefer null for invalid optionals over inventing replacements.
- Never invent missing required facts (title, company, applicationUrl) or other non-existent data.
- If a record is completely off-schema or cannot be fixed without inventing data, omit it from "fixed".
- Return only rows you corrected. Preserve the original index for each fixed row.`;

function chunkEntries<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/** Drop null/undefined optionals so parseJobImportEntry sees a normal import payload. */
function stripNulls(wire: DiscoveredJobWire): Record<string, unknown> {
  const out: Record<string, unknown> = {
    title: wire.title,
    company: wire.company,
    applicationUrl: wire.applicationUrl,
  };
  if (wire.employerRequisitionId != null) {
    out.employerRequisitionId = wire.employerRequisitionId;
  }
  if (wire.location != null) out.location = wire.location;
  if (wire.workplaceType != null) out.workplaceType = wire.workplaceType;
  if (wire.employmentType != null) out.employmentType = wire.employmentType;
  if (wire.salaryMin != null) out.salaryMin = wire.salaryMin;
  if (wire.salaryMax != null) out.salaryMax = wire.salaryMax;
  if (wire.salaryCurrency != null) out.salaryCurrency = wire.salaryCurrency;
  if (wire.sponsorshipStatus != null) {
    out.sponsorshipStatus = wire.sponsorshipStatus;
  }
  if (wire.sourceUrl != null) out.sourceUrl = wire.sourceUrl;
  if (wire.applicationDestination != null) {
    out.applicationDestination = wire.applicationDestination;
  }
  if (wire.postedAt != null) out.postedAt = wire.postedAt;
  return out;
}

/** Wire DiscoveredJob JSON → domain DiscoveredJob (EXTERNAL + hashed externalId). */
function toDiscoveredJob(
  wire: DiscoveredJobWire
): { ok: true; job: DiscoveredJob } | { ok: false; reason: string } {
  return parseJobImportEntry(stripNulls(wire));
}

/** Batched structured LLM repair of improper import entries (max 30 per call). */
export class LlmBatchRepairStep implements PostImportPipelineStep {
  readonly name = 'llm-batch-repair';

  constructor(
    private readonly llm: ILlmObjectGenerator,
    private readonly batchSize = LLM_BATCH_REPAIR_MAX
  ) {}

  async execute(ctx: PostImportRepairContext): Promise<PostImportRepairContext> {
    if (ctx.improper.length === 0) {
      logger.info(`${LOG_PREFIX} skipped; no improper entries`);
      return ctx;
    }

    const batches = chunkEntries(ctx.improper, this.batchSize);
    logger.info(
      {
        improper: ctx.improper.length,
        alreadyRepaired: ctx.repaired.length,
        batchSize: this.batchSize,
        batchCount: batches.length,
      },
      `${LOG_PREFIX} started`
    );

    const repaired: DiscoveredJob[] = [...ctx.repaired];
    const remainingByIndex = new Map<number, ImproperImportEntry>(
      ctx.improper.map((entry) => [entry.index, entry])
    );
    let acceptedThisStep = 0;

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex += 1) {
      const batch = batches[batchIndex] as ImproperImportEntry[];
      logger.info(
        {
          batchIndex: batchIndex + 1,
          batchCount: batches.length,
          batchSize: batch.length,
          indexes: batch.map((item) => item.index),
        },
        `${LOG_PREFIX} requesting structured fix`
      );

      try {
        const { object } = await this.llm.generateObject({
          system: SYSTEM_PROMPT,
          schema: repairBatchSchema,
          schemaName: 'JobImportRepairBatch',
          schemaDescription:
            'DiscoveredJob-shaped fixed import rows; omit unfixable rows from fixed.',
          prompt: [
            'Repair these invalid job import entries when possible.',
            'Each fixed.entry must use the DiscoveredJob import field set; unused optionals must be null.',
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

        logger.info(
          {
            batchIndex: batchIndex + 1,
            proposedFixed: object.fixed.length,
            indexes: object.fixed.map((item) => item.index),
          },
          `${LOG_PREFIX} received structured fix`
        );

        for (const fixed of object.fixed) {
          const mapped = toDiscoveredJob(fixed.entry);
          if (!mapped.ok) {
            logger.warn(
              { index: fixed.index, reason: mapped.reason },
              `${LOG_PREFIX} repaired entry still invalid`
            );
            continue;
          }
          if (!remainingByIndex.has(fixed.index)) {
            logger.warn(
              { index: fixed.index },
              `${LOG_PREFIX} repaired entry index not in current improper set`
            );
            continue;
          }
          const job = mapped.job;
          remainingByIndex.delete(fixed.index);
          repaired.push(job);
          acceptedThisStep += 1;
          logger.info(
            {
              index: fixed.index,
              title: job.title,
              company: job.company,
              applicationUrl: job.applicationUrl,
              source: job.source,
              externalId: job.externalId,
            },
            `${LOG_PREFIX} entry repaired as DiscoveredJob`
          );
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(
          {
            err: message,
            batchIndex: batchIndex + 1,
            batchSize: batch.length,
            indexes: batch.map((item) => item.index),
          },
          `${LOG_PREFIX} batch failed; leaving batch improper`
        );
      }
    }

    const remaining = [...remainingByIndex.values()].sort((a, b) => a.index - b.index);
    logger.info(
      {
        acceptedThisStep,
        repairedTotal: repaired.length,
        remainingImproper: remaining.length,
      },
      `${LOG_PREFIX} finished`
    );

    return {
      improper: remaining,
      repaired,
    };
  }
}
