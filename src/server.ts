import { createApiApp } from './api-composition-root.js';

async function main(): Promise<void> {
  const ctx = await createApiApp();
  const port = ctx.env.API_PORT;

  const server = ctx.app.listen(port, () => {
    console.log(`Jobs API listening on http://localhost:${port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, shutting down…`);
    server.close(async () => {
      await ctx.sequelize.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
