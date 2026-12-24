import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { importFile } from './imports/store.js';

export async function createTables(pool) {
  await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
}

// Safe on every start: a file that is already loaded changes nothing.
export async function loadDemo(pool, file) {
  const result = await importFile(pool, { name: basename(file), bytes: await readFile(file) });
  console.log(result.sameFileAsBefore
    ? 'Demo data was already loaded'
    : `Demo data loaded: ${result.added} rows added, ${result.marked} marked`);
}
