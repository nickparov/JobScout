import type {
  ImproperImportEntry,
  PostImportPipelineStep,
  PostImportRepairContext,
} from './types.js';

/**
 * Ordered post-import pipeline over improper JSON entries.
 * First step is typically LLM batch repair; more steps can be appended later.
 */
export class PostImportJobRepairService {
  constructor(private readonly steps: PostImportPipelineStep[] = []) {}

  async execute(improper: ImproperImportEntry[]): Promise<PostImportRepairContext> {
    let ctx: PostImportRepairContext = {
      improper: [...improper],
      repaired: [],
    };
    for (const step of this.steps) {
      ctx = await step.execute(ctx);
    }
    return ctx;
  }
}
