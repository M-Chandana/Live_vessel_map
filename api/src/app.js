import express from 'express';
import { isConnectionLoss } from './db.js';
import { logText, UserError } from './errors.js';
import { FAULT_TYPES } from './faults/report.js';
import { importRoute } from './imports/route.js';
import { isFromOtherWebsite } from './origin.js';
import { readTime } from './times.js';

// Builds the app without starting it, so tests can run it on any free port.
export function createApp({ checkDatabase, importFile, getPicture, getFaults, getSummary }) {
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

  app.post('/imports', (req, res, next) => {
    if (isFromOtherWebsite(req)) throw new UserError(403, 'Files can only be loaded from this website.');
    next();
  }, importRoute(importFile));

  app.get('/vessels', async (req, res) => {
    const at = readTime(req.query.at);
    if (at === null) throw new UserError(400, 'Give a time in "at", for example /vessels?at=2023-01-01T00:40:00Z');
    res.json(await getPicture(at));
  });

  app.get('/faults', async (req, res) => {
    const { type, mmsi } = req.query;
    if (type !== undefined && !FAULT_TYPES.includes(type)) throw new UserError(400, `The type must be one of: ${FAULT_TYPES.join(', ')}`);
    if (mmsi !== undefined && !/^\d{1,9}$/.test(mmsi)) throw new UserError(400, 'Give a vessel number of up to 9 digits in "mmsi", for example /faults?mmsi=367683020');
    res.json(await getFaults({ type, mmsi }));
  });

  app.get('/summary', async (req, res) => {
    res.json(await getSummary());
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Express recognises an error handler by its four arguments.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (isConnectionLoss(err)) {
      console.error(`Database lost: ${err.message || err.code}`);
      return res.status(503).json({ error: 'The database is not available. Try again in a minute.' });
    }
    if (err instanceof UserError) return res.status(err.status).json({ error: err.message });
    const status = err.status ?? 500;
    if (status >= 500) console.error(`${req.method} ${req.path} failed: ${logText(err)}`);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : 'Bad request' });
  });

  return app;
}
