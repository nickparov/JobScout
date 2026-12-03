import { generateText } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import type {
  ILlmTextGenerator,
  LlmTextGenerateInput,
  LlmTextGenerateResult,
} from '../../application/ports/ILlmTextGenerator.js';

export interface VercelAiOpenAiAdapterOptions {
  apiKey: string;
  model: string;
}

export class VercelAiOpenAiAdapter implements ILlmTextGenerator {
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
}
