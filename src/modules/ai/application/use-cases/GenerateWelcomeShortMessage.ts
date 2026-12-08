import { LlmGenerationError, WritingConfigError } from '../../domain/errors/WritingError.js';
import type { ILlmTextGenerator } from '../../../../platform/llm/application/ports/ILlmTextGenerator.js';

export interface GenerateWelcomeShortMessageInput {
  jobDescription: string;
}

const SYSTEM_PROMPT = `You write very short casual application intro / welcome messages.

Rules:
- Casual, direct, human — like a thoughtful Slack DM or LinkedIn note, not a formal letter.
- 40–80 words max. One short paragraph is ideal.
- Use the candidate's career profile as ground truth — do not invent employers, titles, or skills.
- Mention why this role is interesting in one concrete line tied to the job description.
- No markdown, no bullet lists, no "Dear …", no sign-off blocks.
- Output only the message text.`;

export class GenerateWelcomeShortMessage {
  constructor(
    private readonly llm: ILlmTextGenerator,
    private readonly careerProfile: string
  ) {}

  async execute(
    input: GenerateWelcomeShortMessageInput
  ): Promise<{ text: string }> {
    const jobDescription = input.jobDescription.trim();
    if (!jobDescription) {
      throw new WritingConfigError('Job description is required');
    }
    if (!this.careerProfile.trim()) {
      throw new WritingConfigError(
        'Career profile is missing or empty (docs/career-description.txt)'
      );
    }

    try {
      return await this.llm.generateText({
        system: SYSTEM_PROMPT,
        prompt: [
          '## Candidate career profile',
          this.careerProfile,
          '',
          '## Job description',
          jobDescription,
          '',
          'Write the short welcome message now.',
        ].join('\n'),
      });
    } catch (error) {
      if (error instanceof WritingConfigError) throw error;
      const message =
        error instanceof Error ? error.message : 'LLM request failed';
      throw new LlmGenerationError(message, error);
    }
  }
}
