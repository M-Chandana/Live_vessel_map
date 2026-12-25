import { UserError } from '../errors.js';

// Loads a file and writes one line about it, never its contents. The name comes from the sender, so
// it is quoted: a line break in it cannot look like a line of the log.
export async function loadWithLog(load, file, write = console.log) {
  const name = JSON.stringify(file.name.slice(0, 100));
  const started = Date.now();
  try {
    const result = await load(file);
    const { rowsRead, added, repeated, marked } = result;
    write(`Import of ${name}: ${rowsRead} rows read, ${added} added, ${repeated} repeated, ${marked} marked, ${((Date.now() - started) / 1000).toFixed(1)} s`);
    return result;
  } catch (err) {
    if (err instanceof UserError) write(`Import of ${name} refused with ${err.status}: ${err.message.slice(0, 200)}`);
    throw err;
  }
}
