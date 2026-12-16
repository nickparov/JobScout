import type { DiscoveredJob } from '../../../../../platform/job-kernel/domain/entities/Job.js';
import type { IImportUploadTrace } from '../../ports/IImportUploadTrace.js';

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
  /** Optional run-scoped tracer for Import Debug persistence. */
  trace?: IImportUploadTrace;
};

export interface PostImportPipelineStep {
  readonly name: string;
  execute(ctx: PostImportRepairContext): Promise<PostImportRepairContext>;
}
