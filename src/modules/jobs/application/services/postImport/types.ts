import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';

/** One JSON import row that failed initial parse. */
export type ImproperImportEntry = {
  index: number;
  raw: unknown;
  reason: string;
};

/** Mutable context flowing through post-import pipeline steps. */
export type PostImportRepairContext = {
  improper: ImproperImportEntry[];
  repaired: DiscoveredJob[];
};

export interface PostImportPipelineStep {
  readonly name: string;
  execute(ctx: PostImportRepairContext): Promise<PostImportRepairContext>;
}
