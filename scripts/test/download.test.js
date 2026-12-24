import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { SOURCE } from '../lib/config.js';
import { downloadPart, loadPart } from '../lib/download.js';
import { buildZip, fakeNoaa, HEADER, manyRows, tempDir } from './helpers.js';

const zip = buildZip(HEADER + manyRows(500));
const SIZE = 1000;

test('the project asks NOAA for exactly 40,000,001 bytes', () => {
  assert.equal(SOURCE.lastByte - SOURCE.firstByte + 1, 40_000_001);
});

test('downloads only the requested range', async (t) => {
  const { source, requests } = await fakeNoaa(t, zip, SIZE);
  const bytes = await downloadPart(source);
  assert.deepEqual(bytes, zip.subarray(0, SIZE));
  assert.deepEqual(requests, ['bytes=0-999']);
});

for (const status of [200, 404, 416, 500]) {
  test(`stops when the server replies ${status}`, async (t) => {
    const { source } = await fakeNoaa(t, zip, SIZE, { status });
    await assert.rejects(downloadPart(source), new RegExp(`replied ${status}, but 206`));
  });
}

for (const [problem, contentRange] of [
  ['a different range', `bytes 1-1000/${zip.length}`],
  ['a different full size, meaning NOAA changed the file', `bytes 0-999/${zip.length + 1}`],
  ['no Content-Range at all', null],
]) {
  test(`stops when the server sends ${problem}`, async (t) => {
    const { source } = await fakeNoaa(t, zip, SIZE, { contentRange });
    await assert.rejects(downloadPart(source), /Content-Range is/);
  });
}

test('stops when too few or too many bytes arrive', async (t) => {
  const few = await fakeNoaa(t, zip, SIZE, { body: zip.subarray(0, 999) });
  await assert.rejects(downloadPart(few.source), /has 999 bytes, but 1000 were expected/);
  const many = await fakeNoaa(t, zip, SIZE, { body: zip.subarray(0, 1001) });
  await assert.rejects(downloadPart(many.source), /more than the 1000 bytes/);
});

test('stops when the SHA-256 is wrong, and saves nothing', async (t) => {
  const changed = Buffer.from(zip.subarray(0, SIZE));
  changed[500] ^= 1;
  const { source } = await fakeNoaa(t, zip, SIZE, { body: changed });
  const file = join(await tempDir(t), 'raw', 'part.bin');
  await assert.rejects(loadPart(source, file), /does not match the expected SHA-256/);
  assert.equal(existsSync(file), false);
});

test('stops when the server goes quiet', { timeout: 5000 }, async (t) => {
  const { source } = await fakeNoaa(t, zip, SIZE, { body: zip.subarray(0, 10), leaveOpen: true });
  await assert.rejects(downloadPart(source, undefined, 200), /No data arrived for 0\.2 seconds/);
});

test('an unreachable server gives a message that points to the manual steps', async () => {
  const source = { ...SOURCE, url: 'http://127.0.0.1:1/test.zip' };
  await assert.rejects(downloadPart(source), /Download failed[\s\S]*DATA_PREPARATION\.md/);
});

test('a saved file is reused without downloading again', async (t) => {
  const { source, requests } = await fakeNoaa(t, zip, SIZE);
  const file = join(await tempDir(t), 'raw', 'part.bin');
  await loadPart(source, file);
  await loadPart(source, file);
  assert.equal(requests.length, 1);
});

test('a damaged saved file is reported and left alone', async (t) => {
  const { source, requests } = await fakeNoaa(t, zip, SIZE);
  const file = join(await tempDir(t), 'part.bin');
  await writeFile(file, Buffer.alloc(SIZE));
  await assert.rejects(loadPart(source, file), /saved file .* does not match/);
  assert.deepEqual(await readFile(file), Buffer.alloc(SIZE));
  assert.equal(requests.length, 0);
});
