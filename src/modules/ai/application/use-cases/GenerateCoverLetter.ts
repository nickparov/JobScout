import { LlmGenerationError, WritingConfigError } from '../../domain/errors/WritingError.js';
import type { ILlmTextGenerator } from '../../../../platform/llm/application/ports/ILlmTextGenerator.js';

export interface GenerateCoverLetterInput {
  jobDescription: string;
}

const SYSTEM_PROMPT = `You write short cover letters for job applications.

Rules:
- Sound human, direct, and professional-but-warm (not stiff corporate speak).
- Keep it concise: about 120–180 words, 2–3 short paragraphs max.
- Use the candidate's career profile as ground truth — do not invent employers, titles, or skills.
- Tie 1–2 concrete points from the profile to the job description.
- Explain briefly why this role/company is interesting.
- No placeholders like [Company], no markdown headings, no bullet lists unless essential.
- Do not include a postal address block or "Dear Hiring Manager" letterhead fluff unless a name is known.
- Output only the letter text.`;

export class GenerateCoverLetter {
  constructor(
    private readonly llm: ILlmTextGenerator,
    private readonly careerProfile: string
  ) {}

  async execute(input: GenerateCoverLetterInput): Promise<{ text: string }> {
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
          'Write the cover letter now.',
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
