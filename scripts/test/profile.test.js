import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { CLIP } from '../lib/config.js';
import { profileCsv } from '../lib/profile.js';
import { HEADER, row, tempDir } from './helpers.js';

const run = promisify(execFile);
const script = fileURLToPath(new URL('../profile-data.js', import.meta.url));
const dataDir = fileURLToPath(new URL('../../data/', import.meta.url));
const profile = (...rows) => profileCsv(HEADER + rows.join(''), CLIP);
const files = ['csv', 'manifest.json'].map((ending) => `${CLIP.name}.${ending}`);
const reports = ['profile.json', 'profile.md'].map((ending) => `${CLIP.name}.${ending}`);

test('accepted and rejected rows add up, with a reason for each rejection', () => {
  const { rows, coordinates } = profile(row(), row({ lat: '91.0', lon: '181.0' }), row({ lat: '' }), row({ time: 'noon' }), 'too,short\r\n', row({ name: '"OPEN' }));
  assert.deepEqual(rows, {
    read: 6,
    accepted: 1,
    rejected: 5,
    rejectedByReason: {
      'position outside the globe': 1, 'unreadable position': 1, 'unreadable time': 1, 'wrong number of columns': 1, 'quote that is never closed': 1,
    },
  });
  assert.deepEqual(coordinates.invalid, { unreadable: 1, outsideTheGlobe: 1 });
});

test('bounds, times and vessels come from accepted rows only', () => {
  const { time, coordinates, vessels } = profile(
    row({ mmsi: '1', time: '2023-01-01T00:50:00', lat: '29.8', lon: '-94.6' }),
    row({ time: '2023-01-01T00:05:00', lat: '29.3', lon: '-95.2' }),
    row({ time: '2023-01-01T00:06:00' }),
    row({ mmsi: '2', lat: '91.0' }),
  );
  assert.deepEqual(time, { firstUtc: '2023-01-01T00:05:00Z', lastUtc: '2023-01-01T00:50:00Z' });
  assert.deepEqual([coordinates.latitude, coordinates.longitude], [{ min: 29.3, max: 29.8 }, { min: -95.2, max: -94.6 }]);
  assert.deepEqual(vessels, { distinctIds: 2, rowsWithIdNot9Digits: 1, reportsPerVessel: { fewest: 1, median: 1.5, most: 2 } });
});

test('empty values and "not available" codes are counted separately', () => {
  const { missingValues } = profile(row({ name: '', speed: '102.3' }), row({ speed: '' }), row());
  assert.deepEqual(missingValues.VesselName, { empty: 1, notAvailable: 0 });
  assert.deepEqual(missingValues.SOG, { empty: 1, notAvailable: 1 });
  assert.deepEqual(missingValues.Heading, { empty: 0, notAvailable: 3 }); // The test rows use 511.0.
  assert.deepEqual(missingValues.MMSI, { empty: 0, notAvailable: 0 });
});

test('an exact repeat is not the same as two different reports at one time', () => {
  const { duplicates } = profile(row(), row(), row({ speed: '9.0' }));
  assert.deepEqual(duplicates, { exactRepeats: 1, sameVesselAndTimeButDifferent: 1 });
});

test('rows outside the area or hour are found, and the edges follow the clipping rules', () => {
  const inside = profile(row({ time: '2023-01-01T00:00:00', lat: '29.2', lon: '-95.3' }), row({ time: '2023-01-01T00:59:59', lat: '29.9', lon: '-94.5' }));
  assert.equal(inside.targetCheck.allInside, true);
  const { targetCheck } = profile(row(), row({ lat: '29.90001' }), row({ lon: '-95.30001' }), row({ time: '2023-01-01T01:00:00' }), row({ time: '2022-12-31T23:59:59' }));
  assert.deepEqual([targetCheck.acceptedRowsOutsideArea, targetCheck.acceptedRowsOutsideHour, targetCheck.allInside], [2, 2, false]);
  assert.equal(profile().targetCheck.allInside, false, 'an empty file proves nothing');
});

test('the command rebuilds exactly the reports saved in data/', async (t) => {
  const dir = await tempDir(t);
  await run(process.execPath, [script, '--out', dir]);
  for (const name of reports) assert.equal(await readFile(join(dir, name), 'utf8'), await readFile(join(dataDir, name), 'utf8'), name);
});

test('without the data, the report says pending and holds no numbers', async (t) => {
  const dir = await tempDir(t);
  await assert.rejects(run(process.execPath, [script, '--data', dir]), (err) => err.code === 1 && /marked pending/.test(err.stderr));
  const saved = JSON.parse(await readFile(join(dir, reports[0]), 'utf8'));
  assert.deepEqual(Object.keys(saved), ['status', 'file', 'reason']);
  assert.equal(saved.status, 'pending');
  assert.match(await readFile(join(dir, reports[1]), 'utf8'), /Status: pending/);
});

test('a file that was changed after clipping is reported', async (t) => {
  const dir = await tempDir(t);
  for (const name of files) await copyFile(join(dataDir, name), join(dir, name));
  const csv = join(dir, files[0]);
  await writeFile(csv, (await readFile(csv, 'latin1')) + row({ lat: '10.0' }), 'latin1');
  await assert.rejects(run(process.execPath, [script, '--data', dir]), /outside the area or hour/);
  assert.match(await readFile(join(dir, reports[1]), 'utf8'), /inside the area and hour: NO.*matches its manifest: NO/);
});
