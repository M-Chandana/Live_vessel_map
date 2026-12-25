import { createApp } from './app.js';
import { readPort } from './config.js';
import { checkDatabase, createPool } from './db.js';
import { faultReport } from './faults/report.js';
import { loadWithLog } from './imports/log.js';
import { loadUpload } from './imports/run.js';
import { migrate } from './migrate.js';
import { pictureAt } from './replay/positions.js';
import { serveReplay } from './replay/socket.js';
import { summary } from './replay/summary.js';
import { loadDemo } from './setup.js';

// By default, reachable from this computer only. Docker sets 0.0.0.0 inside its private network.
const HOST = process.env.API_HOST || '127.0.0.1';

try {
  const port = readPort(process.env.API_PORT);
  const pool = createPool();

  if (process.env.PGHOST) {
    for (const name of await migrate(pool)) console.log(`Database migration applied: ${name}`);
    if (process.env.DEMO_FILE) await loadDemo(pool, process.env.DEMO_FILE);
  } else {
    console.log('PGHOST is not set, so the API runs without a database');
  }

  const app = createApp({
    checkDatabase: () => checkDatabase(pool),
    importFile: async (file) => {
      const result = await loadWithLog(loadUpload, file);
      if (result.added > 0) dataChanged();
      return result;
    },
    getPicture: (at) => pictureAt(pool, at),
    getFaults: (filter) => faultReport(pool, process.env.PLANTED_FILE, filter),
    getSummary: () => summary(pool),
  });
  const server = app.listen(port, HOST);
  const dataChanged = serveReplay(server, pool);
  server.on('listening', () => console.log(`API listening on http://${HOST}:${port}`));
  server.on('error', (err) => fail(err.code === 'EADDRINUSE' ? `Port ${port} is already in use` : err.message));
} catch (err) {
  fail(err.message);
}

function fail(message) {
  console.error(`API could not start: ${message}`);
  process.exit(1);
}
