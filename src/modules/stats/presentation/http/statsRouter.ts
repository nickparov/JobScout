import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import type { AddExternalSubmissions } from '../../application/use-cases/AddExternalSubmissions.js';
import type { DecreaseExternalSubmissions } from '../../application/use-cases/DecreaseExternalSubmissions.js';
import type { GetSubmittedWeeklyStats } from '../../application/use-cases/GetSubmittedWeeklyStats.js';

export interface StatsRouterDeps {
  getSubmittedWeeklyStats: GetSubmittedWeeklyStats;
  addExternalSubmissions: AddExternalSubmissions;
  decreaseExternalSubmissions: DecreaseExternalSubmissions;
}

const countBodySchema = z.object({
  count: z.coerce.number().int().min(1).max(500),
});

function statusCodeFromError(error: unknown): number {
  if (
    error &&
    typeof error === 'object' &&
    'statusCode' in error &&
    typeof (error as { statusCode: unknown }).statusCode === 'number'
  ) {
    return (error as { statusCode: number }).statusCode;
  }
  return 500;
}

export function createStatsRouter(deps: StatsRouterDeps): Router {
  const router = Router();

  router.get(
    '/submitted-weekly',
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await deps.getSubmittedWeeklyStats.execute();
        res.json(result);
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/external-submissions/increase',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = countBodySchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'Invalid body: expected { count: number } (1–500)',
          });
          return;
        }
        const result = await deps.addExternalSubmissions.execute(
          parsed.data.count
        );
        res.status(200).json(result);
      } catch (error) {
        const code = statusCodeFromError(error);
        if (code >= 400 && code < 500) {
          res.status(code).json({
            error: error instanceof Error ? error.message : String(error),
          });
          return;
        }
        next(error);
      }
    }
  );

  router.post(
    '/external-submissions/decrease',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = countBodySchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'Invalid body: expected { count: number } (1–500)',
          });
          return;
        }
        const result = await deps.decreaseExternalSubmissions.execute(
          parsed.data.count
        );
        res.status(200).json(result);
      } catch (error) {
        const code = statusCodeFromError(error);
        if (code >= 400 && code < 500) {
          res.status(code).json({
            error: error instanceof Error ? error.message : String(error),
          });
          return;
        }
        next(error);
      }
    }
  );

  return router;
}
