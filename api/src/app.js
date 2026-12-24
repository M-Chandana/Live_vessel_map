import express from 'express';

// Builds the app without starting it, so tests can run it on any free port.
export function createApp({ checkDatabase }) {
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

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Express recognises an error handler by its four arguments.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : 'Bad request' });
  });

  return app;
}
