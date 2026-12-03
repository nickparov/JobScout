export interface LlmTextGenerateInput {
  system: string;
  prompt: string;
}

export interface LlmTextGenerateResult {
  text: string;
}

export interface ILlmTextGenerator {
  generateText(input: LlmTextGenerateInput): Promise<LlmTextGenerateResult>;
}
