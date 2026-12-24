import express from 'express';
import { UserError } from './errors.js';
import { importRoute } from './imports/route.js';

// Builds the app without starting it, so tests can run it on any free port.
export function createApp({ checkDatabase, importFile }) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (req, res) => {
    res.set('Cache-Control', 'no-store').json({ status: 'ok' });
  });

  // Separate from /health, so a database outage does not look like a dead API.
  app.get('/health/database', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await checkDatabase();
      res.json({ status: 'ok' });
    } catch (err) {
      console.error(`Database check failed: ${err.message || err.code}`);
      res.status(503).json({ status: 'error', error: 'Database is not available' });
    }
  });

  app.post('/imports', importRoute(importFile));

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Express recognises an error handler by its four arguments.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof UserError) return res.status(err.status).json({ error: err.message });
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : 'Bad request' });
  });

  return app;
}
