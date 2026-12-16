import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import type { AddExternalSubmissions } from '../../application/use-cases/AddExternalSubmissions.js';
import type { DecreaseExternalSubmissions } from '../../application/use-cases/DecreaseExternalSubmissions.js';
import type { GetSubmittedPeriodStats } from '../../application/use-cases/GetSubmittedPeriodStats.js';
import type { GetSubmittedWeeklyStats } from '../../application/use-cases/GetSubmittedWeeklyStats.js';
import { localDayKey } from '../../application/services/localDayKey.js';

export interface StatsRouterDeps {
  getSubmittedPeriodStats: GetSubmittedPeriodStats;
  getSubmittedWeeklyStats: GetSubmittedWeeklyStats;
  addExternalSubmissions: AddExternalSubmissions;
  decreaseExternalSubmissions: DecreaseExternalSubmissions;
}

const externalBodySchema = z.object({
  value: z.coerce.number().int().min(1).max(500),
  action: z.enum(['increase', 'decrease']),
});

const submittedQuerySchema = z.object({
  grain: z.enum(['day', 'week', 'month']).default('week'),
  anchor: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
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
    '/submitted',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = submittedQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          res.status(400).json({
            error:
              'Invalid query: expected grain=day|week|month and optional anchor=YYYY-MM-DD',
          });
          return;
        }
        const now = new Date();
        const anchor = parsed.data.anchor ?? localDayKey(now);
        try {
          const result = await deps.getSubmittedPeriodStats.execute(
            { grain: parsed.data.grain, anchor },
            now
          );
          res.json(result);
        } catch (error) {
          if (
            error instanceof Error &&
            error.message.startsWith('Invalid day key:')
          ) {
            res.status(400).json({ error: error.message });
            return;
          }
          throw error;
        }
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/weekly',
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await deps.getSubmittedWeeklyStats.execute();
        res.json(result);
      } catch (error) {
        next(error);
      }
    }
  );

  // Single adjust endpoint: action selects increase vs decrease (floor 0).
  router.post(
    '/external',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = externalBodySchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error:
              'Invalid body: expected { value: number (1–500), action: "increase"|"decrease" }',
          });
          return;
        }
        const { value, action } = parsed.data;
        const result =
          action === 'increase'
            ? await deps.addExternalSubmissions.execute(value)
            : await deps.decreaseExternalSubmissions.execute(value);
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
