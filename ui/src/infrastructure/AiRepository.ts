import { request } from './http/client';

export type WritingKind = 'cover_letter' | 'welcome_message';

export interface WritingGenerateResult {
  text: string;
  kind: WritingKind;
}

// HTTP adapter for the ai module (cover letter / welcome text).
export class AiRepository {
  generateText(params: {
    jobDescription: string;
    kind: WritingKind;
  }): Promise<WritingGenerateResult> {
    return request<WritingGenerateResult>('/api/ai/generate/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  }
}

export const aiRepository = new AiRepository();
