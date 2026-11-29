import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import type { DiscoverJobs } from '../../application/use-cases/DiscoverJobs.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';
import type { DiscoverRunRegistry } from '../../infrastructure/runs/DiscoverRunRegistry.js';

export interface RunsRouterDeps {
  discoverRuns: DiscoverRunRegistry;
  discoverJobs: DiscoverJobs;
  baseCriteria: JobSearchCriteria;
  adapterConcurrency: number;
}

const discoverBodySchema = z.object({
  limit: z.coerce.number().int().positive().max(5000).default(50),
});

export function createRunsRouter(deps: RunsRouterDeps): Router {
  const router = Router();

  router.post(
    '/discover',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = discoverBodySchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid body: expected { limit: number }' });
          return;
        }
        const limit = parsed.data.limit;

        let run;
        try {
          run = deps.discoverRuns.start();
        } catch (error) {
          const statusCode =
            error &&
            typeof error === 'object' &&
            'statusCode' in error &&
            typeof (error as { statusCode: unknown }).statusCode === 'number'
              ? (error as { statusCode: number }).statusCode
              : 500;
          res.status(statusCode).json({
            error: error instanceof Error ? error.message : String(error),
          });
          return;
        }

        const runId = run.id;
        res.status(202).json({ id: runId });

        void (async () => {
          try {
            deps.discoverRuns.append(
              runId,
              `Running discover with max new jobs = ${limit}`
            );
            const result = await deps.discoverJobs.execute({
              criteria: {
                ...deps.baseCriteria,
                maxResults: limit,
              },
              adapterConcurrency: deps.adapterConcurrency,
              onJob: (job) => {
                deps.discoverRuns.bumpInserted(runId);
                deps.discoverRuns.append(
                  runId,
                  `+ ${job.title} @ ${job.company}`
                );
              },
            });
            deps.discoverRuns.complete(runId, {
              inserted: result.inserted,
              rediscovered: result.rediscovered,
              filteredOut: result.filteredOut,
              duplicates: result.duplicates,
              runStatus: result.runStatus,
            });
          } catch (error) {
            deps.discoverRuns.fail(
              runId,
              error instanceof Error ? error.message : String(error)
            );
          }
        })();
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/:id', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      res.status(400).json({ error: 'Missing run id' });
      return;
    }
    const run = deps.discoverRuns.get(id);
    if (!run) {
      res.status(404).json({ error: 'Run not found' });
      return;
    }
    res.json(run);
  });

  return router;
}
