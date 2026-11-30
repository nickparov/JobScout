import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import type { DiscoverJobs } from '../../application/use-cases/DiscoverJobs.js';
import type { DiscoverJobsWithAgent } from '../../application/use-cases/DiscoverJobsWithAgent.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';
import {
  LOCATION_SCOPES,
  includeNationwideRemoteForScope,
} from '../../domain/types/LocationScope.js';
import type { DiscoverRunRegistry } from '../../infrastructure/runs/DiscoverRunRegistry.js';
import { agentDiscoveryConfig } from '../../config/agentDiscovery.config.js';

export interface RunsRouterDeps {
  discoverRuns: DiscoverRunRegistry;
  discoverJobs: DiscoverJobs;
  discoverJobsWithAgent: DiscoverJobsWithAgent | null;
  careerProfile: string;
  baseCriteria: JobSearchCriteria;
  adapterConcurrency: number;
  llmConfigured: boolean;
}

const discoverBodySchema = z.object({
  limit: z.coerce.number().int().positive().max(5000).default(50),
});

const workplaceTypeSchema = z.enum(['REMOTE', 'HYBRID', 'ONSITE']);
const locationScopeSchema = z.enum(LOCATION_SCOPES);

const agentDiscoverBodySchema = z.object({
  targetNewActionableJobs: z.coerce.number().int().positive().max(500).optional(),
  maxAgentSteps: z.coerce.number().int().positive().max(200).optional(),
  maxDurationMs: z.coerce.number().int().positive().max(60 * 60_000).optional(),
  maxWebSearchCalls: z.coerce.number().int().positive().max(100).optional(),
  maxSourceCalls: z.coerce.number().int().positive().max(100).optional(),
  maxPageInspections: z.coerce.number().int().positive().max(500).optional(),
  maxFitEvaluations: z.coerce.number().int().positive().max(500).optional(),
  maxRegistrationBatchSize: z.coerce.number().int().positive().max(20).optional(),
  maxConcurrentReads: z.coerce.number().int().positive().max(10).optional(),
  maxUnproductiveSearches: z.coerce.number().int().positive().max(50).optional(),
  maxEstimatedCostUsd: z.coerce.number().positive().max(50).optional(),
  objective: z.string().max(2000).optional(),
  dryRun: z.boolean().optional(),
  workplaceTypes: z.array(workplaceTypeSchema).min(1).max(3).optional(),
  locationScope: locationScopeSchema.optional(),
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

  router.get('/discover-agent/defaults', (_req: Request, res: Response) => {
    res.json({
      ...agentDiscoveryConfig,
      llmConfigured: deps.llmConfigured,
      dryRun: false,
      objective: '',
      workplaceTypes: deps.baseCriteria.workplaceTypes,
      locationScope: deps.baseCriteria.locationScope,
      includeNationwideRemote: deps.baseCriteria.includeNationwideRemote,
      location: deps.baseCriteria.location,
    });
  });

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

  router.post(
    '/discover-agent',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!deps.llmConfigured || !deps.discoverJobsWithAgent) {
          res.status(503).json({
            error: 'Agent discovery requires OPENAI_API_KEY on the API server',
          });
          return;
        }

        const parsed = agentDiscoverBodySchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'Invalid agent discovery body',
            details: parsed.error.flatten(),
          });
          return;
        }

        const body = parsed.data;
        let run;
        try {
          run = deps.discoverRuns.start('discover-agent', {
            dryRun: body.dryRun ?? false,
            config: body,
          });
        } catch (error) {
          res.status(statusCodeFromError(error)).json({
            error: error instanceof Error ? error.message : String(error),
          });
          return;
        }

        const runId = run.id;
        const useCase = deps.discoverJobsWithAgent;
        res.status(202).json({ id: runId });

        void (async () => {
          try {
            deps.discoverRuns.append(
              runId,
              `Running agent discover dryRun=${Boolean(body.dryRun)} target=${
                body.targetNewActionableJobs ?? agentDiscoveryConfig.targetNewActionableJobs
              }`
            );

            const agentSignal = deps.discoverRuns.getAbortSignal(runId);
            const locationScope =
              body.locationScope ?? deps.baseCriteria.locationScope;
            const criteria: JobSearchCriteria = {
              ...deps.baseCriteria,
              ...(body.workplaceTypes
                ? { workplaceTypes: body.workplaceTypes }
                : {}),
              locationScope,
              includeNationwideRemote:
                includeNationwideRemoteForScope(locationScope),
            };
            deps.discoverRuns.append(
              runId,
              `Criteria workplace=[${criteria.workplaceTypes.join(',')}] scope=${criteria.locationScope} nationwideRemote=${criteria.includeNationwideRemote}`
            );
            const result = await useCase.execute({
              criteria,
              careerProfile: deps.careerProfile,
              ...(body.dryRun != null ? { dryRun: body.dryRun } : {}),
              ...(body.objective ? { objective: body.objective } : {}),
              ...(agentSignal ? { signal: agentSignal } : {}),
              hasAdapters: true,
              config: {
                ...(body.targetNewActionableJobs != null
                  ? { targetNewActionableJobs: body.targetNewActionableJobs }
                  : {}),
                ...(body.maxAgentSteps != null
                  ? { maxAgentSteps: body.maxAgentSteps }
                  : {}),
                ...(body.maxDurationMs != null
                  ? { maxDurationMs: body.maxDurationMs }
                  : {}),
                ...(body.maxWebSearchCalls != null
                  ? { maxWebSearchCalls: body.maxWebSearchCalls }
                  : {}),
                ...(body.maxSourceCalls != null
                  ? { maxSourceCalls: body.maxSourceCalls }
                  : {}),
                ...(body.maxPageInspections != null
                  ? { maxPageInspections: body.maxPageInspections }
                  : {}),
                ...(body.maxFitEvaluations != null
                  ? { maxFitEvaluations: body.maxFitEvaluations }
                  : {}),
                ...(body.maxRegistrationBatchSize != null
                  ? { maxRegistrationBatchSize: body.maxRegistrationBatchSize }
                  : {}),
                ...(body.maxConcurrentReads != null
                  ? { maxConcurrentReads: body.maxConcurrentReads }
                  : {}),
                ...(body.maxUnproductiveSearches != null
                  ? { maxUnproductiveSearches: body.maxUnproductiveSearches }
                  : {}),
                ...(body.maxEstimatedCostUsd != null
                  ? { maxEstimatedCostUsd: body.maxEstimatedCostUsd }
                  : {}),
              },
              onLog: (line) => {
                deps.discoverRuns.append(runId, line);
              },
              onProgress: (counters) => {
                deps.discoverRuns.patchCounters(runId, {
                  inserted: counters.pendingInserted,
                  pendingInserted: counters.pendingInserted,
                  needsReview: counters.needsReview,
                  skipped: counters.skipped,
                  rejected: counters.rejected,
                  duplicates: counters.duplicates,
                  webSearches: counters.webSearches,
                  sourceCalls: counters.sourceCalls,
                  pageInspections: counters.pageInspections,
                  fitEvaluations: counters.fitEvaluations,
                  estimatedCostUsd: counters.estimatedCostUsd,
                  wouldInsert: counters.wouldInsert,
                  wouldReview: counters.wouldReview,
                  wouldSkip: counters.wouldSkip,
                  filteredOut: counters.rejected,
                });
              },
            });

            deps.discoverRuns.complete(runId, {
              inserted: result.counters.pendingInserted,
              rediscovered: 0,
              filteredOut: result.counters.rejected,
              duplicates: result.counters.duplicates,
              runStatus: result.stopReason,
              pendingInserted: result.counters.pendingInserted,
              needsReview: result.counters.needsReview,
              skipped: result.counters.skipped,
              rejected: result.counters.rejected,
              webSearches: result.counters.webSearches,
              sourceCalls: result.counters.sourceCalls,
              pageInspections: result.counters.pageInspections,
              fitEvaluations: result.counters.fitEvaluations,
              estimatedCostUsd: result.counters.estimatedCostUsd,
              wouldInsert: result.counters.wouldInsert,
              wouldReview: result.counters.wouldReview,
              wouldSkip: result.counters.wouldSkip,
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
