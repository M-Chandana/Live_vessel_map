import { parentPort, workerData } from 'node:worker_threads';
import { createPool } from '../db.js';
import { UserError } from '../errors.js';
import { importFile } from './store.js';

const pool = createPool();
try {
  const result = await importFile(pool, { name: workerData.name, bytes: Buffer.from(workerData.bytes) });
  parentPort.postMessage({ result });
} catch (err) {
  if (!(err instanceof UserError)) throw err;
  // The error's class and status would be lost on the way to the main thread.
  parentPort.postMessage({ refused: { status: err.status, message: err.message } });
} finally {
  await pool.end();
}
