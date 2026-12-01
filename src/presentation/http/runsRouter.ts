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
          run = deps.discoverRuns.start('discover');
        } catch (error) {
          res.status(statusCodeFromError(error)).json({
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
            const discoverSignal = deps.discoverRuns.getAbortSignal(runId);
            const result = await deps.discoverJobs.execute({
              criteria: {
                ...deps.baseCriteria,
                maxResults: limit,
              },
              adapterConcurrency: deps.adapterConcurrency,
              ...(discoverSignal ? { signal: discoverSignal } : {}),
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

  router.get('/active/current', (_req: Request, res: Response) => {
    const run = deps.discoverRuns.getActive();
    if (!run) {
      res.status(404).json({ error: 'No active run' });
      return;
    }
    res.json(run);
  });

  router.post('/:id/cancel', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      res.status(400).json({ error: 'Missing run id' });
      return;
    }
    const run = deps.discoverRuns.requestCancel(id);
    if (!run) {
      res.status(404).json({ error: 'Run not found' });
      return;
    }
    res.json(run);
  });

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
