import cors from 'cors';
import express, {
  type ErrorRequestHandler,
  type Express,
  type Request,
  type Response,
} from 'express';
import type { JobsRouterDeps } from '../../modules/jobs/presentation/http/jobsRouter.js';
import { createJobsRouter, jobsErrorHandler } from '../../modules/jobs/presentation/http/jobsRouter.js';
import type { StatsRouterDeps } from '../../modules/stats/presentation/http/statsRouter.js';
import { createStatsRouter } from '../../modules/stats/presentation/http/statsRouter.js';
import type { RunsRouterDeps } from '../../modules/discovery/presentation/http/runsRouter.js';
import { createRunsRouter } from '../../modules/discovery/presentation/http/runsRouter.js';
import type { WritingRouterDeps } from '../../modules/ai/presentation/http/writingRouter.js';
import { createWritingRouter, writingErrorHandler } from '../../modules/ai/presentation/http/writingRouter.js';

export interface CreateHttpAppOptions
  extends JobsRouterDeps, StatsRouterDeps, RunsRouterDeps, WritingRouterDeps {
  corsOrigin: string | string[];
}

export function createHttpApp(options: CreateHttpAppOptions): Express {
  const app = express();

  app.use(
    cors({
      origin: options.corsOrigin,
    })
  );
  app.use(express.json());

  app.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.use(
    '/api/jobs',
    createJobsRouter({
      listJobs: options.listJobs,
      deleteJob: options.deleteJob,
      markJobApplied: options.markJobApplied,
      unmarkJobPending: options.unmarkJobPending,
      batchJobActions: options.batchJobActions,
      importJobsFromUrlFile: options.importJobsFromUrlFile,
    })
  );

  app.use(
    '/api/stats',
    createStatsRouter({
      getSubmittedWeeklyStats: options.getSubmittedWeeklyStats,
      addExternalSubmissions: options.addExternalSubmissions,
    })
  );

  app.use(
    '/api/runs',
    createRunsRouter({
      discoverRuns: options.discoverRuns,
      discoverJobs: options.discoverJobs,
      baseCriteria: options.baseCriteria,
      adapterConcurrency: options.adapterConcurrency,
    })
  );

  app.use(
    '/api/writing',
    createWritingRouter({
      generateCoverLetter: options.generateCoverLetter,
      generateWelcomeShortMessage: options.generateWelcomeShortMessage,
      llmConfigured: options.llmConfigured,
    })
  );

  app.use(jobsErrorHandler);
  app.use(writingErrorHandler);

  const fallbackError: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  };
  app.use(fallbackError);

  return app;
}
