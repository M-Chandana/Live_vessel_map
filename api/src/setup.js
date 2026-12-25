import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { importFile } from './imports/store.js';

// Safe on every start: a file that is already loaded changes nothing.
export async function loadDemo(pool, file) {
  const name = basename(file);
  const bytes = await readFile(file).catch((err) => {
    if (err.code !== 'ENOENT') throw err;
    throw new Error(`the demo file is missing. It belongs at data/${name} in the project folder. `
      + 'Bring it back with "git checkout -- data", or make it again with "npm run data:prepare" and "npm run data:damage". '
      + 'Then run "docker compose up --build"');
  });
  const result = await importFile(pool, { name, bytes });
  console.log(result.sameFileAsBefore
    ? 'Demo data was already loaded'
    : `Demo data loaded: ${result.added} rows added, ${result.marked} marked`);
}
