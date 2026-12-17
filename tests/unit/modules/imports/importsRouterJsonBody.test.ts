import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createImportsRouter,
  JSON_BODY_IMPORT_MAX_ENTRIES,
} from '../../../../src/modules/imports/presentation/http/importsRouter.js';
import { InMemoryJsonImportUploadStore } from '../../../../src/modules/imports/infrastructure/persistence/InMemoryJsonImportUploadStore.js';
import type { ImportJobsFromJsonFile } from '../../../../src/modules/imports/application/use-cases/ImportJobsFromJsonFile.js';
import type { ImportJobsFromUrlFile } from '../../../../src/modules/imports/application/use-cases/ImportJobsFromUrlFile.js';
import { createHttpApp } from '../../../../src/platform/http/createHttpApp.js';

function listen(app: ReturnType<typeof createHttpApp>): Promise<{
  server: Server;
  baseUrl: string;
}> {
  const server = createServer(app);
  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({ server, baseUrl: `http://127.0.0.1:${address.port}` });
    });
    server.on('error', reject);
  });
}

describe('POST /api/imports/json', () => {
  let server: Server | undefined;

  afterEach(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server!.close((err) => (err ? reject(err) : resolve()));
    });
    server = undefined;
  });

  async function startWithExecute(
    execute: ImportJobsFromJsonFile['execute']
  ): Promise<string> {
    const importJobsFromJsonFile = {
      execute,
    } as unknown as ImportJobsFromJsonFile;
    const importJobsFromUrlFile = {
      execute: vi.fn(),
    } as unknown as ImportJobsFromUrlFile;

    const app = createHttpApp({
      corsOrigin: '*',
      routes: [
        {
          path: '/api/imports',
          router: createImportsRouter({
            importJobsFromJsonFile,
            importJobsFromUrlFile,
            jsonImportUploadStore: new InMemoryJsonImportUploadStore(),
          }),
        },
      ],
    });

    const listening = await listen(app);
    server = listening.server;
    return listening.baseUrl;
  }

  it('imports a JSON array body and returns use-case counters', async () => {
    const execute = vi.fn().mockResolvedValue({
      read: 1,
      invalid: 0,
      repaired: 0,
      duplicates: 0,
      unique: 1,
      inserted: 1,
      rediscovered: 0,
      uploadId: 'up-1',
    });
    const baseUrl = await startWithExecute(execute);

    const jobs = [
      {
        title: 'Software Engineer',
        company: 'Acme',
        applicationUrl: 'https://jobs.example.com/apply/123',
      },
    ];
    const response = await fetch(`${baseUrl}/api/imports/json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jobs),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      read: 1,
      invalid: 0,
      repaired: 0,
      duplicates: 0,
      unique: 1,
      inserted: 1,
      rediscovered: 0,
      uploadId: 'up-1',
    });
    expect(execute).toHaveBeenCalledWith({
      content: JSON.stringify(jobs),
      label: 'json-body',
    });
  });

  it('rejects a non-array JSON body with 400', async () => {
    const execute = vi.fn();
    const baseUrl = await startWithExecute(execute);

    const response = await fetch(`${baseUrl}/api/imports/json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Nope' }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'Body must be a JSON array of job objects',
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects arrays over the max entry count with 400', async () => {
    const execute = vi.fn();
    const baseUrl = await startWithExecute(execute);

    const jobs = Array.from({ length: JSON_BODY_IMPORT_MAX_ENTRIES + 1 }, (_, i) => ({
      title: `Job ${i}`,
      company: 'Acme',
      applicationUrl: `https://jobs.example.com/apply/${i}`,
    }));

    const response = await fetch(`${baseUrl}/api/imports/json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jobs),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: `Body array must have at most ${JSON_BODY_IMPORT_MAX_ENTRIES} entries`,
    });
    expect(execute).not.toHaveBeenCalled();
  });
});
