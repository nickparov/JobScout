import { Router, type Request, type Response, type NextFunction } from 'express';
import type { GetSubmittedWeeklyStats } from '../../application/use-cases/GetSubmittedWeeklyStats.js';

export interface StatsRouterDeps {
  getSubmittedWeeklyStats: GetSubmittedWeeklyStats;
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

  return router;
}
