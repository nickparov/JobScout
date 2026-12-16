import { z } from 'zod';
import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import type { ILlmObjectGenerator } from '../../../../../platform/llm/application/ports/ILlmObjectGenerator.js';
import { logger } from '../../../../../platform/logging/logger.js';
import { parseJobImportEntry } from '../../util/parseJobImportEntry.js';
import { mapPool } from './mapPool.js';
import type {
  ImproperImportEntry,
  PostImportPipelineStep,
  PostImportRepairContext,
} from './types.js';

export const LLM_BATCH_REPAIR_SIZE = 5;
export const LLM_BATCH_REPAIR_CONCURRENCY = 4;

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

type BatchWorkerResult = {
  accepted: DiscoveredJob[];
  acceptedIndexes: number[];
  failed: boolean;
};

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

/** Parallel structured LLM repair of improper import entries (batch size 5 by default). */
export class LlmBatchRepairStep implements PostImportPipelineStep {
  readonly name = 'llm-batch-repair';

  constructor(
    private readonly llm: ILlmObjectGenerator,
    private readonly batchSize = LLM_BATCH_REPAIR_SIZE,
    private readonly concurrency = LLM_BATCH_REPAIR_CONCURRENCY
  ) {}

  async execute(ctx: PostImportRepairContext): Promise<PostImportRepairContext> {
    if (ctx.improper.length === 0) {
      logger.info(`${LOG_PREFIX} skipped; no improper entries`);
      await ctx.trace?.append({
        level: 'info',
        step: this.name,
        eventType: 'skipped',
        message: 'No improper entries to repair',
      });
      return ctx;
    }

    const batches = chunkEntries(ctx.improper, this.batchSize);
    logger.info(
      {
        improper: ctx.improper.length,
        alreadyRepaired: ctx.repaired.length,
        batchSize: this.batchSize,
        concurrency: this.concurrency,
        batchCount: batches.length,
      },
      `${LOG_PREFIX} started`
    );
    await ctx.trace?.append({
      level: 'info',
      step: this.name,
      eventType: 'started',
      message: `Repairing ${ctx.improper.length} improper entries`,
      payload: {
        improper: ctx.improper.length,
        batchSize: this.batchSize,
        concurrency: this.concurrency,
        batchCount: batches.length,
      },
    });

    const batchResults = await mapPool(
      batches,
      this.concurrency,
      (batch, batchIndex) => this.repairBatch(batch, batchIndex, batches.length, ctx)
    );

    const remainingByIndex = new Map<number, ImproperImportEntry>(
      ctx.improper.map((entry) => [entry.index, entry])
    );
    const repaired: DiscoveredJob[] = [...ctx.repaired];
    let acceptedThisStep = 0;

    for (const result of batchResults) {
      for (let i = 0; i < result.accepted.length; i += 1) {
        const job = result.accepted[i] as DiscoveredJob;
        const index = result.acceptedIndexes[i] as number;
        if (!remainingByIndex.has(index)) continue;
        remainingByIndex.delete(index);
        repaired.push(job);
        acceptedThisStep += 1;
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
    await ctx.trace?.append({
      level: 'info',
      step: this.name,
      eventType: 'finished',
      message: `Accepted ${acceptedThisStep}; ${remaining.length} still improper`,
      payload: {
        acceptedThisStep,
        repairedTotal: repaired.length,
        remainingImproper: remaining.length,
      },
    });

    return {
      improper: remaining,
      repaired,
      ...(ctx.trace ? { trace: ctx.trace } : {}),
    };
  }

  private async repairBatch(
    batch: ImproperImportEntry[],
    batchIndex: number,
    batchCount: number,
    ctx: PostImportRepairContext
  ): Promise<BatchWorkerResult> {
    const indexes = batch.map((item) => item.index);
    logger.info(
      {
        batchIndex: batchIndex + 1,
        batchCount,
        batchSize: batch.length,
        indexes,
      },
      `${LOG_PREFIX} requesting structured fix`
    );
    await ctx.trace?.append({
      level: 'info',
      step: this.name,
      eventType: 'batch_request',
      message: `Requesting fix for batch ${batchIndex + 1}/${batchCount}`,
      payload: { batchIndex: batchIndex + 1, batchCount, batchSize: batch.length, indexes },
    });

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
      await ctx.trace?.append({
        level: 'info',
        step: this.name,
        eventType: 'batch_response',
        message: `Received ${object.fixed.length} proposed fixes for batch ${batchIndex + 1}`,
        payload: {
          batchIndex: batchIndex + 1,
          proposedFixed: object.fixed.length,
          indexes: object.fixed.map((item) => item.index),
        },
      });

      const accepted: DiscoveredJob[] = [];
      const acceptedIndexes: number[] = [];
      const batchIndexSet = new Set(indexes);

      for (const fixed of object.fixed) {
        const mapped = toDiscoveredJob(fixed.entry);
        if (!mapped.ok) {
          logger.warn(
            { index: fixed.index, reason: mapped.reason },
            `${LOG_PREFIX} repaired entry still invalid`
          );
          await ctx.trace?.append({
            level: 'warn',
            step: this.name,
            eventType: 'entry_rejected',
            message: `Repaired entry still invalid at index ${fixed.index}`,
            payload: { index: fixed.index, reason: mapped.reason },
          });
          continue;
        }
        if (!batchIndexSet.has(fixed.index)) {
          logger.warn(
            { index: fixed.index },
            `${LOG_PREFIX} repaired entry index not in current improper set`
          );
          await ctx.trace?.append({
            level: 'warn',
            step: this.name,
            eventType: 'entry_rejected',
            message: `Repaired entry index ${fixed.index} not in batch`,
            payload: { index: fixed.index },
          });
          continue;
        }
        const job = mapped.job;
        accepted.push(job);
        acceptedIndexes.push(fixed.index);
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
        await ctx.trace?.append({
          level: 'info',
          step: this.name,
          eventType: 'entry_repaired',
          message: `Repaired index ${fixed.index}: ${job.title}`,
          payload: {
            index: fixed.index,
            title: job.title,
            company: job.company,
            applicationUrl: job.applicationUrl,
          },
        });
      }

      return { accepted, acceptedIndexes, failed: false };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(
        {
          err: message,
          batchIndex: batchIndex + 1,
          batchSize: batch.length,
          indexes,
        },
        `${LOG_PREFIX} batch failed; leaving batch improper`
      );
      await ctx.trace?.append({
        level: 'error',
        step: this.name,
        eventType: 'batch_failed',
        message: `Batch ${batchIndex + 1} failed: ${message}`,
        payload: { batchIndex: batchIndex + 1, batchSize: batch.length, indexes, error: message },
      });
      return { accepted: [], acceptedIndexes: [], failed: true };
    }
  }
}
