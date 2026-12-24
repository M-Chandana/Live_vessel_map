// Shows how well the checks find planted faults: npm run data:score
// Runs in Docker against an empty test database. See compose.test.yaml.
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPool } from '../api/src/db.js';
import { faultReport } from '../api/src/faults/report.js';
import { importFile } from '../api/src/imports/store.js';
import { migrate } from '../api/src/migrate.js';
import { CLIP } from './lib/config.js';
import { damageCsv } from './lib/damage.js';
import { sha256 } from './lib/download.js';

const SEEDS = [20230101, 1, 2, 3, 4, 5]; // The demo seed first. All were chosen before seeing any result.

const clean = await readFile(new URL(`../data/${CLIP.name}.csv`, import.meta.url));
const dir = await mkdtemp(join(tmpdir(), 'score-'));
const pool = createPool();
await migrate(pool);

const percent = (share) => (share === null ? '-' : `${Math.round(share * 100)}%`);

async function check(bytes, plantedFile) {
  await pool.query('TRUNCATE imports, vessels, positions, rejected_rows RESTART IDENTITY');
  await importFile(pool, { name: 'score.csv', bytes });
  return faultReport(pool, plantedFile);
}

console.log('| Data | Fault | Planted | Caught | Missed | Marked by mistake | Precision | Recall |\n|---|---|---|---|---|---|---|---|');
for (const seed of SEEDS) {
  const { csv, planted } = damageCsv(clean.toString('latin1'), { seed, startUtc: CLIP.startUtc });
  const bytes = Buffer.from(csv, 'latin1');
  const plantedFile = join(dir, `${seed}.json`);
  await writeFile(plantedFile, JSON.stringify({ ...planted, damagedFile: { sha256: sha256(bytes) } }));
  const { scores } = await check(bytes, plantedFile);
  for (const { type, countedIn, planted: count, caught, missed, markedByMistake, precision, recall } of scores) {
    console.log(`| Seed ${seed} | ${type} (${countedIn}) | ${count} | ${caught} | ${missed} | ${markedByMistake} | ${percent(precision)} | ${percent(recall)} |`);
  }
}

const { faults } = await check(clean, null);
const count = (type) => faults.filter((fault) => fault.type === type).length;
console.log(`\nClean hour, nothing planted: ${count('repeatedRows')} vessels with repeated rows, ${count('silentVessel')} silences, `
  + `${count('wrongTimeZone')} wrong clocks, ${count('stoppedReporting')} vessels that stopped reporting`);
await pool.end();
