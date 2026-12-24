import { Worker } from 'node:worker_threads';
import { UserError } from '../errors.js';
import { createQueue } from './queue.js';

const MAX_MEMORY_MB = 2048;

// Loads a file in a separate thread, so a large file cannot freeze or stop the API.
function importInWorker({ name, bytes }) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), {
      workerData: { name, bytes },
      resourceLimits: { maxOldGenerationSizeMb: MAX_MEMORY_MB },
    });
    worker.once('message', ({ result, refused }) => (refused ? reject(new UserError(refused.status, refused.message)) : resolve(result)));
    worker.once('error', (err) => reject(err.code === 'ERR_WORKER_OUT_OF_MEMORY'
      ? new UserError(413, 'The file needs too much memory. Split it into smaller files.')
      : err));
    // Does nothing if a result or an error arrived first.
    worker.once('exit', () => reject(new Error('The import stopped without an answer')));
  });
}

// The only way in, so that uploads can never skip the queue.
export const loadUpload = createQueue(importInWorker);
