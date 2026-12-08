import { resolve } from 'node:path';
import type { ILlmTextGenerator } from '../../../platform/llm/application/ports/ILlmTextGenerator.js';
import { VercelAiOpenAiAdapter } from '../../../platform/llm/infrastructure/VercelAiOpenAiAdapter.js';
import { GenerateCoverLetter } from '../application/use-cases/GenerateCoverLetter.js';
import { GenerateWelcomeShortMessage } from '../application/use-cases/GenerateWelcomeShortMessage.js';
import { loadCareerProfile } from '../infrastructure/career/loadCareerProfile.js';

export interface AiStackOptions {
  openaiApiKey: string | undefined;
  openaiModel: string;
  careerDescriptionPath: string;
  /** Shared adapter when already constructed at the composition root. */
  llm?: ILlmTextGenerator | null;
}

export interface AiStack {
  llmConfigured: boolean;
  llm: ILlmTextGenerator | null;
  generateCoverLetter: GenerateCoverLetter | null;
  generateWelcomeShortMessage: GenerateWelcomeShortMessage | null;
}

export function createAiStack(options: AiStackOptions): AiStack {
  const careerProfile = loadCareerProfile(resolve(options.careerDescriptionPath));
  const llm =
    options.llm !== undefined
      ? options.llm
      : options.openaiApiKey
        ? new VercelAiOpenAiAdapter({
            apiKey: options.openaiApiKey,
            model: options.openaiModel,
          })
        : null;
  const llmConfigured = Boolean(llm);

  if (!llm) {
    return {
      llmConfigured: false,
      llm: null,
      generateCoverLetter: null,
      generateWelcomeShortMessage: null,
    };
  }

  return {
    llmConfigured,
    llm,
    generateCoverLetter: new GenerateCoverLetter(llm, careerProfile),
    generateWelcomeShortMessage: new GenerateWelcomeShortMessage(llm, careerProfile),
  };
}
