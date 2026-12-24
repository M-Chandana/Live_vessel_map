import { createApp } from './app.js';
import { readPort } from './config.js';
import { checkDatabase, createPool } from './db.js';
import { loadUpload } from './imports/run.js';
import { createTables, loadDemo } from './setup.js';

// By default, reachable from this computer only. Docker sets 0.0.0.0 inside its private network.
const HOST = process.env.API_HOST || '127.0.0.1';

try {
  const port = readPort(process.env.API_PORT);
  const pool = createPool();

  if (process.env.PGHOST) {
    await createTables(pool);
    if (process.env.DEMO_FILE) await loadDemo(pool, process.env.DEMO_FILE);
  } else {
    console.log('PGHOST is not set, so the API runs without a database');
  }

  const app = createApp({
    checkDatabase: () => checkDatabase(pool),
    importFile: loadUpload,
  });
  const server = app.listen(port, HOST);
  server.on('listening', () => console.log(`API listening on http://${HOST}:${port}`));
  server.on('error', (err) => fail(err.code === 'EADDRINUSE' ? `Port ${port} is already in use` : err.message));
} catch (err) {
  fail(err.message);
}

function fail(message) {
  console.error(`API could not start: ${message}`);
  process.exit(1);
}
