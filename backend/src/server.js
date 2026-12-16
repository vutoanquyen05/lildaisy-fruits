import { createApp } from './app.js';
import { ENV } from './config/env.js';
import { runMigrationsAndSeed } from './db/migrate.js';
import { pool } from './db/pool.js';

async function startServer() {
  await runMigrationsAndSeed();

  const app = createApp();
  const server = app.listen(ENV.port, () => {
    console.log(`Lil'Daisy Fruits server listening on:`);
    console.log(`  Storefront : http://localhost:${ENV.port}`);
    console.log(`  Admin Web  : http://localhost:${ENV.port}/admin-web/`);
    console.log(`  Health API : http://localhost:${ENV.port}/api/health`);
    console.log(`  Adminer DB : http://localhost:${ENV.adminerPort}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch(async error => {
  console.error('Failed to start server:', error);
  await pool.end();
  process.exit(1);
});
