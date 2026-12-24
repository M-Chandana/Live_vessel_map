import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { COLUMNS } from '../../shared/ais.js';
import { CLIP, createClip, MEASURED } from '../lib/config.js';
import { sha256 } from '../lib/download.js';
import { prepareData } from '../lib/prepare.js';
import { buildZip, fakeNoaa, HEADER, manyRows, row, tempDir } from './helpers.js';

const run = promisify(execFile);
const dataDir = fileURLToPath(new URL('../../data/', import.meta.url));
const zip = buildZip(HEADER + manyRows(5000));
const partSize = Math.floor(zip.length / 2);

async function readAll(dir) {
  const names = (await readdir(dir)).sort();
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readFile(join(dir, name), 'latin1')])));
}

test('the whole pipeline gives identical files each time', async (t) => {
  const dir = await tempDir(t);
  const { source } = await fakeNoaa(t, zip, partSize);
  const options = { source, clip: CLIP, rawFile: join(dir, 'part.bin') };
  const { manifest } = await prepareData({ ...options, outDir: join(dir, 'one') });
  await prepareData({ ...options, outDir: join(dir, 'two') });
  await prepareData({ ...options, outDir: join(dir, 'two') });

  const first = await readAll(join(dir, 'one'));
  assert.deepEqual(first, await readAll(join(dir, 'two')));
  assert.deepEqual(Object.keys(first), [`${CLIP.name}.csv`, `${CLIP.name}.manifest.json`, `${CLIP.name}.rejects.jsonl`]);
  assert.ok(manifest.counts.kept > 0 && manifest.counts.kept < manifest.counts.recordsRead);
});

test('bytes outside plain ASCII are saved unchanged', async (t) => {
  const dir = await tempDir(t);
  const text = HEADER + row({ name: 'CAF\xe9' });
  const small = buildZip(text);
  const { source } = await fakeNoaa(t, small, small.length);
  await prepareData({ source, clip: CLIP, rawFile: join(dir, 'part.bin'), outDir: dir });
  assert.deepEqual(await readFile(join(dir, `${CLIP.name}.csv`)), Buffer.from(text, 'latin1'));
});

test('the result is the same on computers set to UTC and to Indian time', async (t) => {
  const dir = await tempDir(t);
  const { source } = await fakeNoaa(t, zip, partSize);
  const module = pathToFileURL(fileURLToPath(new URL('../lib/prepare.js', import.meta.url))).href;
  const results = {};
  for (const [zone, offset] of [['UTC', 0], ['Asia/Kolkata', -330]]) {
    const outDir = join(dir, zone.replace('/', '-'));
    const options = { source, clip: CLIP, rawFile: join(dir, `${offset}.bin`), outDir };
    const code = `import { prepareData } from ${JSON.stringify(module)};
      await prepareData(${JSON.stringify(options)});
      process.stdout.write(String(new Date(2023, 0, 1).getTimezoneOffset()));`; // console.log would add colour codes in some terminals.
    const { stdout } = await run(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ: zone } });
    assert.equal(Number(stdout), offset, `the test really ran in ${zone}`);
    results[zone] = await readAll(outDir);
  }
  assert.deepEqual(results.UTC, results['Asia/Kolkata']);
});

test('the hour can be chosen, and a bad start is refused', () => {
  assert.equal(CLIP.name, 'houston_2023-01-01T00');
  const clip = createClip('2023-01-01T23:30:00');
  assert.equal(clip.endUtc, '2023-01-02T00:30:00');
  assert.equal(clip.name, 'houston_2023-01-01T233000');
  assert.throws(() => createClip('2023-01-01 01:00'), /start must look like/);
});

test('a result that differs from the measured values stops the run and saves nothing', async (t) => {
  const dir = await tempDir(t);
  const { source } = await fakeNoaa(t, zip, partSize);
  const options = { source, clip: CLIP, rawFile: join(dir, 'part.bin'), outDir: join(dir, 'out') };
  await assert.rejects(prepareData({ ...options, measured: { vessels: 5 } }), /vessels: expected 5, got \d+/);
  await assert.rejects(readdir(options.outDir), /ENOENT/);
});

test('the command reports a problem and exits with an error', async (t) => {
  const dir = await tempDir(t);
  const raw = join(dir, 'bad.bin');
  await writeFile(raw, 'too short');
  const script = fileURLToPath(new URL('../prepare-data.js', import.meta.url));
  await assert.rejects(run(process.execPath, [script, '--raw', raw, '--out', dir]), (err) => {
    assert.equal(err.code, 1);
    assert.match(err.stderr, /Data preparation stopped: .* has 9 bytes/);
    return true;
  });
});

// Checks the real files in data/ in a second, simpler way that does not use the clipping code.
test('the saved demo hour matches its manifest and the measured values', async () => {
  const bytes = await readFile(join(dataDir, `${CLIP.name}.csv`));
  const manifest = JSON.parse(await readFile(join(dataDir, `${CLIP.name}.manifest.json`), 'utf8'));
  assert.equal(sha256(bytes), manifest.output.sha256);

  const [header, ...rows] = bytes.toString('latin1').trimEnd().split('\r\n').map((line) => line.split(','));
  assert.deepEqual(header, COLUMNS);
  assert.equal(rows.length, MEASURED.kept);
  assert.equal(new Set(rows.map((r) => r[0])).size, MEASURED.vessels);
  assert.ok(rows.every((r) => r[1].startsWith('2023-01-01T00:')));
  assert.ok(rows.every((r) => r[2] >= 29.2 && r[2] <= 29.9 && r[3] >= -95.3 && r[3] <= -94.5));
});
