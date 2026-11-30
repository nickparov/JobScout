import cors from 'cors';
import express, {
  type ErrorRequestHandler,
  type Express,
  type Request,
  type Response,
} from 'express';
import type { JobsRouterDeps } from './jobsRouter.js';
import { createJobsRouter, jobsErrorHandler } from './jobsRouter.js';
import type { StatsRouterDeps } from './statsRouter.js';
import { createStatsRouter } from './statsRouter.js';
import type { RunsRouterDeps } from './runsRouter.js';
import { createRunsRouter } from './runsRouter.js';
import type { WritingRouterDeps } from './writingRouter.js';
import { createWritingRouter, writingErrorHandler } from './writingRouter.js';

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
    })
  );

  app.use(
    '/api/runs',
    createRunsRouter({
      discoverRuns: options.discoverRuns,
      discoverJobs: options.discoverJobs,
      discoverJobsWithAgent: options.discoverJobsWithAgent,
      careerProfile: options.careerProfile,
      baseCriteria: options.baseCriteria,
      adapterConcurrency: options.adapterConcurrency,
      llmConfigured: options.llmConfigured,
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
