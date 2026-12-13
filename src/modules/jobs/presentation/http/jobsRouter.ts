import { Router, type Request, type Response, type NextFunction } from 'express';
import multer, { MulterError } from 'multer';
import { z } from 'zod';
import { JobNotFoundError } from '../../domain/errors/JobNotFoundError.js';
import type { BatchJobActions } from '../../application/use-cases/BatchJobActions.js';
import type { DeleteJob } from '../../application/use-cases/DeleteJob.js';
import type { ImportJobsFromJsonFile } from '../../application/use-cases/ImportJobsFromJsonFile.js';
import type { ImportJobsFromUrlFile } from '../../application/use-cases/ImportJobsFromUrlFile.js';
import type { ListJobs } from '../../application/use-cases/ListJobs.js';
import type { MarkJobApplied } from '../../application/use-cases/MarkJobApplied.js';
import type { UnmarkJobPending } from '../../application/use-cases/UnmarkJobPending.js';
import type { IJsonImportUploadStore } from '../../application/ports/IJsonImportUploadStore.js';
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

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const name = file.originalname.toLowerCase();
    if (!name.endsWith('.json')) {
      cb(new Error('Only .json files are accepted'));
      return;
    }
    cb(null, true);
  },
});

export interface JobsRouterDeps {
  listJobs: ListJobs;
  deleteJob: DeleteJob;
  markJobApplied: MarkJobApplied;
  unmarkJobPending: UnmarkJobPending;
  batchJobActions: BatchJobActions;
  importJobsFromUrlFile: ImportJobsFromUrlFile;
  importJobsFromJsonFile: ImportJobsFromJsonFile;
  jsonImportUploadStore: IJsonImportUploadStore;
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

  router.post('/import-urls', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Missing file field "file"' });
        return;
      }
      const content = req.file.buffer.toString('utf8');
      const result = await deps.importJobsFromUrlFile.execute({ content });
      res.json(result);
    } catch (err) {
      if (err instanceof Error) {
        const message = err.message;
        if (
          message.includes('Invalid JSON') ||
          message.includes('JSON array') ||
          message.includes('exactly one') ||
          message.includes('Only .json')
        ) {
          res.status(400).json({ error: message });
          return;
        }
      }
      next(err);
    }
  });

  router.post('/import-jobs', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Missing file field "file"' });
        return;
      }
      const content = req.file.buffer.toString('utf8');
      const result = await deps.importJobsFromJsonFile.execute({ content });
      res.json(result);
    } catch (err) {
      if (err instanceof Error) {
        const message = err.message;
        if (
          message.includes('Invalid JSON') ||
          message.includes('JSON array') ||
          message.includes('exactly one') ||
          message.includes('Only .json')
        ) {
          res.status(400).json({ error: message });
          return;
        }
      }
      next(err);
    }
  });

  router.get('/import-uploads', async (req, res, next) => {
    try {
      const limitRaw = req.query.limit;
      const limit =
        typeof limitRaw === 'string' && Number.isFinite(Number(limitRaw))
          ? Number(limitRaw)
          : 50;
      const runs = await deps.jsonImportUploadStore.listUploads(limit);
      res.json({ runs });
    } catch (err) {
      next(err);
    }
  });

  router.get('/import-uploads/:id', async (req, res, next) => {
    try {
      const { id } = idParamsSchema.parse(req.params);
      const detail = await deps.jsonImportUploadStore.getUploadWithEvents(id);
      if (!detail) {
        res.status(404).json({ error: 'Import upload not found' });
        return;
      }
      res.json(detail);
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
  if (err instanceof MulterError) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (err instanceof Error && err.message.includes('Only .json')) {
    res.status(400).json({ error: err.message });
    return;
  }
  next(err);
}
