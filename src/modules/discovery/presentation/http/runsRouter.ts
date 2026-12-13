import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { logger } from '../../../../platform/logging/logger.js';
import type { DiscoverJobs } from '../../application/use-cases/DiscoverJobs.js';
import {
  applyDiscoveryLocationMode,
  DISCOVERY_LOCATION_MODES,
} from '../../domain/types/DiscoveryLocationMode.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';
import type { DiscoverRunRegistry } from '../../infrastructure/runs/DiscoverRunRegistry.js';
import { setDiscoveryProgressSink } from '../../infrastructure/utils/discoveryProgress.js';

export interface RunsRouterDeps {
  discoverRuns: DiscoverRunRegistry;
  discoverJobs: DiscoverJobs;
  baseCriteria: JobSearchCriteria;
  adapterConcurrency: number;
}

const discoverBodySchema = z.object({
  limit: z.coerce.number().int().positive().max(5000).default(50),
  locationMode: z.enum(DISCOVERY_LOCATION_MODES).default('CHICAGO'),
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
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = discoverBodySchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'Invalid body: expected { limit: number, locationMode?: CHICAGO|US_REMOTE|US_HYBRID }',
          });
          return;
        }
        const { limit, locationMode } = parsed.data;

        let run;
        try {
          run = await deps.discoverRuns.start('discover');
        } catch (error) {
          res.status(statusCodeFromError(error)).json({
            error: error instanceof Error ? error.message : String(error),
          });
          return;
        }

        const runId = run.id;
        res.status(202).json({ id: runId });

        void (async () => {
          setDiscoveryProgressSink((line, level) => {
            void deps.discoverRuns.append(runId, line, level ?? 'info');
          });
          try {
            await deps.discoverRuns.append(
              runId,
              `Running discover with max new jobs = ${limit}, locationMode=${locationMode}`,
              'info'
            );
            const discoverSignal = deps.discoverRuns.getAbortSignal(runId);
            const result = await deps.discoverJobs.execute({
              criteria: {
                ...applyDiscoveryLocationMode(deps.baseCriteria, locationMode),
                maxResults: limit,
              },
              adapterConcurrency: deps.adapterConcurrency,
              ...(discoverSignal ? { signal: discoverSignal } : {}),
              onJob: (job) => {
                void deps.discoverRuns.recordInsertedJob(runId, job.id);
                void deps.discoverRuns.append(
                  runId,
                  `+ ${job.title} @ ${job.company}`,
                  'info'
                );
              },
              onCounters: (counters) => {
                deps.discoverRuns.patchCounters(runId, counters);
              },
            });
            await deps.discoverRuns.complete(runId, {
              inserted: result.inserted,
              rediscovered: result.rediscovered,
              filteredOut: result.filteredOut,
              duplicates: result.duplicates,
              runStatus: result.runStatus,
            });
          } catch (error) {
            logger.error(
              { err: error instanceof Error ? error.message : String(error) },
              'Discover run failed'
            );
            await deps.discoverRuns.fail(
              runId,
              error instanceof Error ? error.message : String(error)
            );
          } finally {
            setDiscoveryProgressSink(undefined);
          }
        })();
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limitRaw = req.query.limit;
      const limit =
        typeof limitRaw === 'string' && Number.isFinite(Number(limitRaw))
          ? Number(limitRaw)
          : 50;
      const runs = await deps.discoverRuns.list(limit);
      res.json({ runs });
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/active/current',
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const run = await deps.discoverRuns.getActive();
        if (!run) {
          res.status(404).json({ error: 'No active run' });
          return;
        }
        res.json(run);
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/:id/cancel',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const rawId = req.params.id;
        const id = Array.isArray(rawId) ? rawId[0] : rawId;
        if (!id) {
          res.status(400).json({ error: 'Missing run id' });
          return;
        }
        const run = await deps.discoverRuns.requestCancel(id);
        if (!run) {
          res.status(404).json({ error: 'Run not found' });
          return;
        }
        res.json(run);
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/:id/jobs',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const rawId = req.params.id;
        const id = Array.isArray(rawId) ? rawId[0] : rawId;
        if (!id) {
          res.status(400).json({ error: 'Missing run id' });
          return;
        }
        const run = await deps.discoverRuns.get(id);
        if (!run) {
          res.status(404).json({ error: 'Run not found' });
          return;
        }
        const items = await deps.discoverRuns.listInsertedJobs(id);
        res.json({ items });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const rawId = req.params.id;
        const id = Array.isArray(rawId) ? rawId[0] : rawId;
        if (!id) {
          res.status(400).json({ error: 'Missing run id' });
          return;
        }
        const run = await deps.discoverRuns.get(id);
        if (!run) {
          res.status(404).json({ error: 'Run not found' });
          return;
        }
        res.json(run);
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
