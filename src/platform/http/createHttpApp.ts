import cors from 'cors';
import express, {
  type ErrorRequestHandler,
  type Express,
  type Request,
  type Response,
  type Router,
} from 'express';

export interface HttpRouteMount {
  path: string;
  router: Router;
}

export interface CreateHttpAppOptions {
  corsOrigin: string | string[];
  routes: HttpRouteMount[];
  errorHandlers?: ErrorRequestHandler[];
}

/** Express shell only — feature routers are mounted by composition roots. */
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

  for (const mount of options.routes) {
    app.use(mount.path, mount.router);
  }

  for (const handler of options.errorHandlers ?? []) {
    app.use(handler);
  }

  const fallbackError: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  };
  app.use(fallbackError);

  return app;
}
