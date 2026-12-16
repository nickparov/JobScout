import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { JobNotFoundError } from '../../domain/errors/JobNotFoundError.js';
import type { BatchJobActions } from '../../application/use-cases/BatchJobActions.js';
import type { DeleteJob } from '../../application/use-cases/DeleteJob.js';
import type { ListJobs } from '../../application/use-cases/ListJobs.js';
import type { MarkJobApplied } from '../../application/use-cases/MarkJobApplied.js';
import type { UnmarkJobPending } from '../../application/use-cases/UnmarkJobPending.js';
import { toJobDto } from './jobDto.js';

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  sortBy: z.enum(['status', 'discoveredAt']).default('status'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

const idParamsSchema = z.object({
  id: z.string().min(1),
});

const batchBodySchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(50),
  action: z.enum(['apply', 'unmark', 'remove']),
});

export interface JobsRouterDeps {
  listJobs: ListJobs;
  deleteJob: DeleteJob;
  markJobApplied: MarkJobApplied;
  unmarkJobPending: UnmarkJobPending;
  batchJobActions: BatchJobActions;
}

export function createJobsRouter(deps: JobsRouterDeps): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = listQuerySchema.parse(req.query);
      const result = await deps.listJobs.execute({
        page: query.page,
        sortBy: query.sortBy,
        sortDir: query.sortDir,
        ...(query.q ? { q: query.q } : {}),
      });
      res.json({
        items: result.items.map(toJobDto),
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/batch', async (req, res, next) => {
    try {
      const body = batchBodySchema.parse(req.body);
      const result = await deps.batchJobActions.execute(body);
      if (result.action === 'remove') {
        res.json({ deleted: result.deleted });
        return;
      }
      res.json({ items: result.items.map(toJobDto) });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = idParamsSchema.parse(req.params);
      await deps.deleteJob.execute(id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/apply', async (req, res, next) => {
    try {
      const { id } = idParamsSchema.parse(req.params);
      const job = await deps.markJobApplied.execute(id);
      res.json(toJobDto(job));
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/unmark', async (req, res, next) => {
    try {
      const { id } = idParamsSchema.parse(req.params);
      const job = await deps.unmarkJobPending.execute(id);
      res.json(toJobDto(job));
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function jobsErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (err instanceof JobNotFoundError) {
    res.status(404).json({ error: err.message, code: err.code });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: 'Invalid request', issues: err.issues });
    return;
  }
  next(err);
}
