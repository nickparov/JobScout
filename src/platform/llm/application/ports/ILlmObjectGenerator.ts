import type { z } from 'zod';

export interface LlmObjectGenerateInput<TSchema extends z.ZodType> {
  system: string;
  prompt: string;
  schema: TSchema;
  schemaName?: string;
  schemaDescription?: string;
}

export interface LlmObjectGenerateResult<T> {
  object: T;
}

/** Structured LLM generation (Vercel AI generateText + Output.object). */
export interface ILlmObjectGenerator {
  generateObject<TSchema extends z.ZodType>(
    input: LlmObjectGenerateInput<TSchema>
  ): Promise<LlmObjectGenerateResult<z.infer<TSchema>>>;
}
