// Counts what is in the clean hour and saves a report. Run: npm run data:profile
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CLIP } from './lib/config.js';
import { sha256 } from './lib/download.js';
import { save } from './lib/files.js';
import { profileCsv, toMarkdown } from './lib/profile.js';

const DATA_DIR = fileURLToPath(new URL('../data/', import.meta.url));

try {
  const { values } = parseArgs({
    options: { data: { type: 'string', default: DATA_DIR }, out: { type: 'string' } },
  });
  const profile = await createProfile(values.data);
  const out = values.out ?? values.data;
  await mkdir(out, { recursive: true });
  await save(join(out, `${CLIP.name}.profile.json`), `${JSON.stringify(profile, null, 2)}\n`);
  await save(join(out, `${CLIP.name}.profile.md`), toMarkdown(profile));

  if (profile.status === 'pending') throw new Error(`the report is marked pending. ${profile.reason}`);
  const { rows, vessels, targetCheck, file } = profile;
  console.log(`${rows.read} rows read, ${rows.accepted} accepted, ${rows.rejected} rejected, ${vessels.distinctIds} vessels`);
  console.log(`Saved ${CLIP.name}.profile.json and ${CLIP.name}.profile.md`);
  if (!targetCheck.allInside) throw new Error('some accepted rows are outside the area or hour');
  if (!file.matchesManifest) throw new Error('the file does not match its manifest. Rebuild it with "npm run data:prepare"');
} catch (err) {
  console.error(`Data profile: ${err.message}`);
  process.exitCode = 1;
}

async function createProfile(dir) {
  const name = `${CLIP.name}.csv`;
  let bytes;
  let manifest;
  try {
    bytes = await readFile(join(dir, name));
    manifest = JSON.parse(await readFile(join(dir, `${CLIP.name}.manifest.json`), 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    // No numbers at all, so nobody can mistake them for measured ones.
    return { status: 'pending', file: { name }, reason: 'The clean file or its manifest is missing. Run "npm run data:prepare" first.' };
  }

  const profile = profileCsv(bytes.toString('latin1'), CLIP);
  const { recordsRead, kept, outside, setAside } = manifest.counts;
  const hash = sha256(bytes);
  return {
    status: 'complete',
    file: { name, sizeBytes: bytes.length, sha256: hash, matchesManifest: hash === manifest.output.sha256 && kept === profile.rows.accepted },
    source: {
      from: `${CLIP.name}.manifest.json`,
      rowsRead: recordsRead,
      kept,
      outside: outside.areaOnly + outside.hourOnly + outside.areaAndHour,
      setAsideAsBad: setAside.total,
    },
    ...profile,
  };
}
