import express, {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from 'express';
import multer, { MulterError } from 'multer';
import { z } from 'zod';
import type { IJsonImportUploadStore } from '../../application/ports/IJsonImportUploadStore.js';
import type { ImportJobsFromJsonFile } from '../../application/use-cases/ImportJobsFromJsonFile.js';
import type { ImportJobsFromUrlFile } from '../../application/use-cases/ImportJobsFromUrlFile.js';

const idParamsSchema = z.object({
  id: z.string().min(1),
});

/** Cap body-array imports so a single request cannot flood upsert. */
export const JSON_BODY_IMPORT_MAX_ENTRIES = 500;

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

/** Same 2MB cap as multipart json-file uploads; applied only on POST /json. */
const jsonBodyParser = express.json({ limit: '2mb' });

export interface ImportsRouterDeps {
  importJobsFromUrlFile: ImportJobsFromUrlFile;
  importJobsFromJsonFile: ImportJobsFromJsonFile;
  jsonImportUploadStore: IJsonImportUploadStore;
}

function isImportValidationError(message: string): boolean {
  return (
    message.includes('Invalid JSON') ||
    message.includes('JSON array') ||
    message.includes('exactly one') ||
    message.includes('Only .json')
  );
}

export function createImportsRouter(deps: ImportsRouterDeps): Router {
  const router = Router();

  router.post('/url-file', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Missing file field "file"' });
        return;
      }
      const content = req.file.buffer.toString('utf8');
      const result = await deps.importJobsFromUrlFile.execute({ content });
      res.json(result);
    } catch (err) {
      if (err instanceof Error && isImportValidationError(err.message)) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  router.post('/json-file', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Missing file field "file"' });
        return;
      }
      const content = req.file.buffer.toString('utf8');
      const result = await deps.importJobsFromJsonFile.execute({ content });
      res.json(result);
    } catch (err) {
      if (err instanceof Error && isImportValidationError(err.message)) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  // Plain JSON array body — same ImportJobsFromJsonFile pipeline as /json-file.
  router.post('/json', jsonBodyParser, async (req, res, next) => {
    try {
      if (!Array.isArray(req.body)) {
        res.status(400).json({ error: 'Body must be a JSON array of job objects' });
        return;
      }
      if (req.body.length > JSON_BODY_IMPORT_MAX_ENTRIES) {
        res.status(400).json({
          error: `Body array must have at most ${JSON_BODY_IMPORT_MAX_ENTRIES} entries`,
        });
        return;
      }
      const result = await deps.importJobsFromJsonFile.execute({
        content: JSON.stringify(req.body),
        label: 'json-body',
      });
      res.json(result);
    } catch (err) {
      if (err instanceof Error && isImportValidationError(err.message)) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const limitRaw = req.query.limit;
      const limit =
        typeof limitRaw === 'string' && Number.isFinite(Number(limitRaw))
          ? Number(limitRaw)
          : 50;
      const imports = await deps.jsonImportUploadStore.listUploads(limit);
      res.json({ imports });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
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

  return router;
}

export function importsErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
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
