import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, beforeEach, test } from 'node:test';
import { createPool } from '../../src/db.js';
import { faultReport } from '../../src/faults/report.js';
import { findSilences } from '../../src/faults/silence.js';
import { importFile } from '../../src/imports/store.js';
import { sha256 } from '../../src/imports/parse.js';
import { migrate } from '../../src/migrate.js';
import { dataFile, dataUrl, file, HEADER, interrupted, row } from '../helpers.js';

const pool = createPool();
const plantedFile = fileURLToPath(dataUrl('.planted-faults.json'));
const clear = () => pool.query('TRUNCATE imports, vessels, positions, rejected_rows RESTART IDENTITY');
const reports = (mmsi, ...times) => times.map((time) => row({ mmsi, time: `2023-01-01T${time}` })).join('');
const load = (...rows) => importFile(pool, file(HEADER + rows.join('')));
const silences = async () => (await findSilences(pool)).map(({ mmsi, to, minutes }) => [mmsi, to !== null, minutes]);
// Reports every minute, so that the data itself has no hole.
const steady = reports('1', ...Array.from({ length: 60 }, (_, m) => `00:${String(m).padStart(2, '0')}:00`));

before(() => migrate(pool));
beforeEach(clear);
after(() => pool.end());

test('all three planted faults are found in the demo file', async () => {
  const planted = JSON.parse(await dataFile('.planted-faults.json'));
  await importFile(pool, { name: 'demo.csv', bytes: await dataFile('.damaged.csv') });
  const { scores, faults } = await faultReport(pool, plantedFile);

  const [repeated, silent, shifted] = scores;
  assert.deepEqual(repeated, { type: 'repeatedRows', countedIn: 'rows', planted: 438, caught: 438, missed: 0, markedByMistake: 0, precision: 1, recall: 1 });
  assert.deepEqual([silent.planted, silent.caught, silent.missed, silent.markedByMistake, silent.precision, silent.recall], [1, 1, 0, 20, 0.0476, 1]);
  assert.deepEqual(shifted, { type: 'wrongTimeZone', countedIn: 'vessels', planted: 1, caught: 1, missed: 0, markedByMistake: 0, precision: 1, recall: 1 });

  const found = faults.filter((f) => f.type === 'silentVessel' && f.planted);
  assert.deepEqual(found.map((f) => [f.mmsi, f.name, f.from, f.to]), [
    [planted.silentVessel.mmsi, 'CAPT JIM', planted.silentVessel.lastReportBeforeUtc, planted.silentVessel.firstReportAfterUtc],
  ]);
  assert.equal(found[0].explanation, 'No report for 21 minutes, then it came back. Its path in between is not known.');
  assert.match(faults.find((f) => f.type === 'wrongTimeZone').explanation, /^54 reports are 5:30 ahead .* left off the map\.$/);
  assert.equal(silent.markedByMistake, faults.filter((f) => f.type === 'silentVessel' && !f.planted).length);
  assert.equal(faults.filter((f) => f.type === 'repeatedRows').reduce((sum, f) => sum + f.rows, 0), 438);
});

test('loading another file does not change the demo score', async () => {
  await importFile(pool, { name: 'demo.csv', bytes: await dataFile('.damaged.csv') });
  const before = (await faultReport(pool, plantedFile)).scores;
  await load(steady, reports('2', '00:00:00', '00:30:00'));
  assert.deepEqual((await faultReport(pool, plantedFile)).scores, before);
});

test('for a file nobody planted faults in, the score is unknown, not zero', async () => {
  await load(steady, steady);
  const { scores, faults } = await faultReport(pool, plantedFile);
  assert.ok(scores.every((s) => ['planted', 'caught', 'missed', 'markedByMistake', 'precision', 'recall'].every((key) => s[key] === null)));
  assert.deepEqual(faults.map((f) => [f.type, f.rows, f.planted]), [['repeatedRows', 60, null]]);
});

test('a silence counts from exactly 20 minutes', async () => {
  await load(steady, reports('2', '00:10:00', '00:29:59', '00:50:00'), reports('3', '00:10:00', '00:30:00', '00:50:01'));
  assert.deepEqual(await silences(), [['3', true, 20], ['2', true, 20], ['3', true, 20]]);
});

test('a vessel that never came back is listed as stopped, not as silent', async () => {
  await load(steady, reports('2', '00:05:00', '00:39:00'), reports('3', '00:40:00'));
  const { faults } = await faultReport(pool, null);
  assert.deepEqual(faults.map((f) => [f.type, f.mmsi, f.to, f.dataStopsAt]), [['silentVessel', '2', '2023-01-01T00:39:00Z', null], ['stoppedReporting', '2', null, '2023-01-01T00:59:00Z']]);
});

test('files from different days do not make vessels silent in between', async () => {
  await load(steady, reports('2', '00:01:00', '00:10:00', '00:19:00', '00:28:00', '00:37:00', '00:46:00', '00:55:00'));
  await load(steady.replaceAll('T00:', 'T05:'), reports('2', '05:01:00', '05:30:00', '05:58:00'));
  assert.deepEqual(await silences(), [['2', true, 29], ['2', true, 28]]);
});

test('repeated rows do not hide a silence, and wrong-clock rows do not create one', async () => {
  const shifted = steady.replaceAll('1,2023-01-01T00:', '9,2023-01-01T05:').replaceAll(/T05:(\d\d)/g, (_, m) => (m < 30 ? `T05:${Number(m) + 30}` : `T06:${String(m - 30).padStart(2, '0')}`));
  await load(steady, steady.replaceAll('1,2023', '2,2023'), shifted, reports('3', '00:10:00', '00:35:00', '00:35:00', '00:50:00'));
  const { faults } = await faultReport(pool, null);
  assert.deepEqual(faults.map((f) => [f.type, f.mmsi, f.rows]), [['wrongTimeZone', '9', 60], ['repeatedRows', '3', 1], ['silentVessel', '3', 0]]);
});

test('a silence has its real length, even when no other vessel reported in that time', async () => {
  await load(reports('2', '00:00:00', '00:40:00'));
  assert.deepEqual(await silences(), [['2', true, 40]]);
  await load(reports('3', '00:05:00', '00:39:00'));
  assert.deepEqual(await silences(), [['2', true, 40], ['3', true, 34]]);
});

test('after an hour with no report from anyone, the data is missing, not the vessel', async () => {
  await load(reports('2', '00:00:00', '00:59:59'));
  assert.deepEqual(await silences(), [['2', true, 59]]);
  await clear();
  await load(reports('2', '00:00:00', '01:00:00'));
  assert.deepEqual(await silences(), []);
  await load(reports('3', '00:30:00', '00:45:00', '01:00:00'));
  assert.deepEqual(await silences(), [['2', true, 60]], 'now the data has no such break');
});

test('a vessel that stopped before a break in the data is listed with the time until that break', async () => {
  await load(steady, reports('2', '00:10:00'), steady.replaceAll('T00:', 'T05:'), reports('2', '05:45:00'));
  assert.deepEqual(await silences(), [['2', false, 49]]);
  const { faults: [fault] } = await faultReport(pool, null);
  assert.deepEqual([fault.to, fault.dataStopsAt], [null, '2023-01-01T00:59:00Z'], 'not the end of the second file');
});

test('when another file has good times for a wrong-clock vessel, the report says that it is on the map', async () => {
  await importFile(pool, { name: 'demo.csv', bytes: await dataFile('.damaged.csv') });
  await importFile(pool, { name: 'clean.csv', bytes: await dataFile('.csv') });
  const { faults } = await faultReport(pool, plantedFile);
  assert.match(faults.find((f) => f.type === 'wrongTimeZone').explanation, /The map shows other reports of this vessel/);
});

test('without the planted list, the same faults are found and only the scores are missing', async () => {
  await importFile(pool, { name: 'demo.csv', bytes: await dataFile('.damaged.csv') });
  const withList = await faultReport(pool, plantedFile);
  const without = await faultReport(pool, `${plantedFile}.missing`);
  assert.ok(without.scores.every(({ planted, caught }) => planted === null && caught === null));
  const found = ({ faults }) => faults.map(({ planted, ...rest }) => rest);
  assert.deepEqual(found(without), found(withList));
});

// Everything the checks find is really there, but only part of it was planted.
test('only what was planted counts as caught, and everything else as marked by mistake', async (t) => {
  const others = steady.replaceAll('1,2023', '2,2023') + steady.replaceAll('1,2023', '3,2023');
  const late = (mmsi) => reports(mmsi, '05:40:00', '05:50:00', '06:00:00');
  const silent = reports('4', '00:00:00', '00:25:00', '00:30:00', '00:55:00');
  const repeats = row({ mmsi: '1', time: '2023-01-01T00:05:00' }) + row({ mmsi: '2', time: '2023-01-01T00:05:00' });
  const rows = [steady, others, silent, late('8'), late('9'), repeats].join('');
  const { bytes } = file(HEADER + rows);
  const lines = rows.split('\r\n').length; // The header takes line 1, so this is the line of the last row.

  const dir = await mkdtemp(join(tmpdir(), 'planted-'));
  t.after(() => rm(dir, { recursive: true }));
  const list = join(dir, 'planted.json');
  await writeFile(list, JSON.stringify({
    damagedFile: { sha256: sha256(bytes).toString('hex') },
    repeatedRows: { rows: [{ line: lines, mmsi: '2' }] },
    silentVessel: { mmsi: '4', silentFromUtc: '2023-01-01T00:31:00Z', silentUntilUtc: '2023-01-01T00:51:00Z' },
    wrongTimeZone: { mmsi: '9' },
  }));
  await importFile(pool, { name: 'x.csv', bytes });
  const { scores, faults } = await faultReport(pool, list);
  assert.deepEqual(scores.map((s) => [s.type, s.planted, s.caught, s.markedByMistake]), [
    ['repeatedRows', 1, 1, 1], ['silentVessel', 1, 1, 1], ['wrongTimeZone', 1, 1, 1],
  ]);
  assert.deepEqual(faults.filter((f) => f.planted).map((f) => [f.type, f.mmsi, f.from]).sort(), [
    ['repeatedRows', '2', '2023-01-01T00:05:00Z'], ['silentVessel', '4', '2023-01-01T00:30:00Z'], ['wrongTimeZone', '9', '2023-01-01T05:40:00Z'],
  ]);
});

test('planted faults that are not found count as missed', async (t) => {
  const { bytes } = file(HEADER + steady);
  const dir = await mkdtemp(join(tmpdir(), 'planted-'));
  t.after(() => rm(dir, { recursive: true }));
  const list = join(dir, 'planted.json');
  await writeFile(list, JSON.stringify({
    damagedFile: { sha256: sha256(bytes).toString('hex') },
    repeatedRows: { rows: [{ line: 5, mmsi: '1' }, { line: 6, mmsi: '1' }] },
    silentVessel: { mmsi: '1', silentFromUtc: '2023-01-01T00:20:00Z', silentUntilUtc: '2023-01-01T00:40:00Z' },
    wrongTimeZone: { mmsi: '1' },
  }));
  await importFile(pool, { name: 'x.csv', bytes });
  const { scores } = await faultReport(pool, list);
  assert.deepEqual(scores.map((s) => [s.planted, s.caught, s.missed, s.precision, s.recall]), [[2, 0, 2, null, 0], [1, 0, 1, null, 0], [1, 0, 1, null, 0]]);
});

test('the report can be limited to one type or one vessel, and counts and scores stay complete', async () => {
  await importFile(pool, { name: 'demo.csv', bytes: await dataFile('.damaged.csv') });
  const all = await faultReport(pool, plantedFile);
  const some = await faultReport(pool, plantedFile, { type: 'silentVessel', mmsi: '367683020' });
  assert.deepEqual(some.faults, all.faults.filter((f) => f.type === 'silentVessel' && f.mmsi === '367683020'));
  assert.equal(some.faults.length, 1);
  assert.deepEqual([some.counts, some.scores], [all.counts, all.scores]);
  assert.deepEqual(all.counts, { repeatedRows: all.counts.repeatedRows, silentVessel: 21, wrongTimeZone: 1, stoppedReporting: 23 });
  assert.equal(all.faults.length, Object.values(all.counts).reduce((sum, count) => sum + count));
});

test('a file loaded while the report is being made is either in it completely or not at all', async () => {
  await load(steady);
  const extra = () => load(reports('77', '00:00:00', '00:30:00'));
  assert.deepEqual((await faultReport(interrupted(pool, extra), null)).faults, []);
  assert.deepEqual((await faultReport(pool, null)).faults.map((f) => [f.type, f.mmsi]), [['silentVessel', '77'], ['stoppedReporting', '77']]);
});
