import { UserError } from '../errors.js';

const MAX_BYTES = 200 * 1024 * 1024;
const MAX_FILES = 50;

// Loads files one at a time, in the order they arrive. Waiting files stay in memory, so their
// number and total size are limited.
export function createQueue(load, { maxBytes = MAX_BYTES, maxFiles = MAX_FILES } = {}) {
  let last = Promise.resolve();
  let waitingFiles = 0;
  let waitingBytes = 0;

  return (file) => {
    const size = file.bytes.length;
    if (waitingFiles >= maxFiles || (waitingFiles > 0 && waitingBytes + size > maxBytes)) {
      throw new UserError(503, 'Other files are still being loaded. Try again in a minute.');
    }
    waitingFiles++;
    waitingBytes += size;
    const job = last.then(() => load(file)).finally(() => {
      waitingFiles--;
      waitingBytes -= size;
    });
    last = job.catch(() => {}); // One failed file must not stop the ones behind it.
    return job;
  };
}
