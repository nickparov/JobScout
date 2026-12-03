import { resolve } from 'node:path';
import type { ILlmTextGenerator } from '../application/ports/ILlmTextGenerator.js';
import { GenerateCoverLetter } from '../application/use-cases/GenerateCoverLetter.js';
import { GenerateWelcomeShortMessage } from '../application/use-cases/GenerateWelcomeShortMessage.js';
import { loadCareerProfile } from '../infrastructure/career/loadCareerProfile.js';
import { VercelAiOpenAiAdapter } from '../infrastructure/llm/VercelAiOpenAiAdapter.js';

export interface AiStackOptions {
  openaiApiKey: string | undefined;
  openaiModel: string;
  careerDescriptionPath: string;
}

export interface AiStack {
  llmConfigured: boolean;
  llm: ILlmTextGenerator | null;
  generateCoverLetter: GenerateCoverLetter | null;
  generateWelcomeShortMessage: GenerateWelcomeShortMessage | null;
}

export function createAiStack(options: AiStackOptions): AiStack {
  const careerProfile = loadCareerProfile(resolve(options.careerDescriptionPath));
  const llmConfigured = Boolean(options.openaiApiKey);

  if (!options.openaiApiKey) {
    return {
      llmConfigured: false,
      llm: null,
      generateCoverLetter: null,
      generateWelcomeShortMessage: null,
    };
  }

  const llm = new VercelAiOpenAiAdapter({
    apiKey: options.openaiApiKey,
    model: options.openaiModel,
  });

  return {
    llmConfigured,
    llm,
    generateCoverLetter: new GenerateCoverLetter(llm, careerProfile),
    generateWelcomeShortMessage: new GenerateWelcomeShortMessage(
      llm,
      careerProfile
    ),
  };
}
