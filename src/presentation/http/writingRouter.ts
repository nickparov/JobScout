import {
  Router,
  type ErrorRequestHandler,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { z } from 'zod';
import {
  LlmGenerationError,
  WritingConfigError,
} from '../../domain/errors/WritingError.js';
import type { GenerateCoverLetter } from '../../application/use-cases/GenerateCoverLetter.js';
import type { GenerateWelcomeShortMessage } from '../../application/use-cases/GenerateWelcomeShortMessage.js';

const bodySchema = z.object({
  jobDescription: z.string().min(1, 'Job description is required'),
  kind: z.enum(['cover_letter', 'welcome_message']),
});

export interface WritingRouterDeps {
  generateCoverLetter: GenerateCoverLetter | null;
  generateWelcomeShortMessage: GenerateWelcomeShortMessage | null;
  llmConfigured: boolean;
}

export function createWritingRouter(deps: WritingRouterDeps): Router {
  const router = Router();

  router.post(
    '/generate',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!deps.llmConfigured) {
          throw new WritingConfigError(
            'OPENAI_API_KEY is not configured on the API server'
          );
        }

        const body = bodySchema.parse(req.body);

        if (body.kind === 'cover_letter') {
          if (!deps.generateCoverLetter) {
            throw new WritingConfigError('Cover letter generator is unavailable');
          }
          const result = await deps.generateCoverLetter.execute({
            jobDescription: body.jobDescription,
          });
          res.json({ text: result.text, kind: body.kind });
          return;
        }

        if (!deps.generateWelcomeShortMessage) {
          throw new WritingConfigError(
            'Welcome message generator is unavailable'
          );
        }
        const result = await deps.generateWelcomeShortMessage.execute({
          jobDescription: body.jobDescription,
        });
        res.json({ text: result.text, kind: body.kind });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}

export const writingErrorHandler: ErrorRequestHandler = (
  err,
  _req,
  res,
  next
) => {
  if (err instanceof WritingConfigError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  if (err instanceof LlmGenerationError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  if (err instanceof z.ZodError) {
    const message = err.issues.map((i) => i.message).join('; ') || 'Invalid request';
    res.status(400).json({ error: message });
    return;
  }
  next(err);
};
