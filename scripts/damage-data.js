// Makes a damaged copy of the clean hour and lists every change. Run: npm run data:damage
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CLIP } from './lib/config.js';
import { damageCsv } from './lib/damage.js';
import { sha256 } from './lib/download.js';
import { save } from './lib/files.js';

const DATA_DIR = fileURLToPath(new URL('../data/', import.meta.url));
const DEFAULT_SEED = '20230101'; // The date of the data. Chosen before seeing any result.

try {
  const { values } = parseArgs({
    options: { seed: { type: 'string', default: DEFAULT_SEED }, out: { type: 'string', default: DATA_DIR } },
  });
  if (!/^\d+$/.test(values.seed)) throw new Error(`The seed must be a whole number, but it is "${values.seed}"`);

  const cleanName = `${CLIP.name}.csv`;
  const clean = await readFile(join(DATA_DIR, cleanName));
  const manifest = JSON.parse(await readFile(join(DATA_DIR, `${CLIP.name}.manifest.json`), 'utf8'));
  if (sha256(clean) !== manifest.output.sha256) {
    throw new Error(`${cleanName} does not match its manifest. Rebuild it with "npm run data:prepare"`);
  }

  const { csv, planted } = damageCsv(clean.toString('latin1'), { seed: Number(values.seed), startUtc: CLIP.startUtc });
  const damaged = Buffer.from(csv, 'latin1');
  const damagedName = `${CLIP.name}.damaged.csv`;
  const list = {
    note: 'Answer key for scoring only. The code that finds faults must never read this file.',
    cleanFile: { name: cleanName, sha256: sha256(clean) },
    damagedFile: { name: damagedName, sha256: sha256(damaged) },
    ...planted,
  };

  await mkdir(values.out, { recursive: true });
  await save(join(values.out, damagedName), damaged);
  await save(join(values.out, `${CLIP.name}.planted-faults.json`), `${JSON.stringify(list, null, 2)}\n`);

  const { rows, silentVessel, wrongTimeZone } = planted;
  console.log(`Seed ${planted.seed}: ${rows.clean} clean rows became ${rows.damaged}`);
  console.log(`  Repeated rows:   ${rows.repeatsAdded}`);
  console.log(`  Silent vessel:   ${silentVessel.mmsi} ${silentVessel.name}, ${silentVessel.silentFromUtc} to ${silentVessel.silentUntilUtc}, ${rows.removed} rows removed`);
  console.log(`  Wrong time zone: ${wrongTimeZone.mmsi} ${wrongTimeZone.name}, ${wrongTimeZone.rows.length} rows with times 5:30 ahead`);
} catch (err) {
  console.error(`Damage script stopped: ${err.message}`);
  process.exitCode = 1;
}
