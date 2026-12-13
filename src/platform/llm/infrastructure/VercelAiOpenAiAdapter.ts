import { generateText, Output } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import type { z } from 'zod';
import type {
  ILlmObjectGenerator,
  LlmObjectGenerateInput,
  LlmObjectGenerateResult,
} from '../application/ports/ILlmObjectGenerator.js';
import type {
  ILlmTextGenerator,
  LlmTextGenerateInput,
  LlmTextGenerateResult,
} from '../application/ports/ILlmTextGenerator.js';

export interface VercelAiOpenAiAdapterOptions {
  apiKey: string;
  model: string;
}

/** OpenAI via Vercel AI SDK — text (Write) and structured objects (import repair). */
export class VercelAiOpenAiAdapter implements ILlmTextGenerator, ILlmObjectGenerator {
  private readonly model;

  constructor(options: VercelAiOpenAiAdapterOptions) {
    const openai = createOpenAI({ apiKey: options.apiKey });
    this.model = openai(options.model);
  }

  async generateText(input: LlmTextGenerateInput): Promise<LlmTextGenerateResult> {
    const result = await generateText({
      model: this.model,
      system: input.system,
      prompt: input.prompt,
    });
    return { text: result.text.trim() };
  }

  async generateObject<TSchema extends z.ZodType>(
    input: LlmObjectGenerateInput<TSchema>
  ): Promise<LlmObjectGenerateResult<z.infer<TSchema>>> {
    const result = await generateText({
      model: this.model,
      system: input.system,
      prompt: input.prompt,
      output: Output.object({
        schema: input.schema,
        ...(input.schemaName ? { name: input.schemaName } : {}),
        ...(input.schemaDescription
          ? { description: input.schemaDescription }
          : {}),
      }),
    });
    return { object: result.output as z.infer<TSchema> };
  }
}
