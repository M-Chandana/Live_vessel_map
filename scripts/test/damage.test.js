import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { CLIP } from '../lib/config.js';
import { damageCsv, RULES } from '../lib/damage.js';
import { createRandom } from '../lib/random.js';
import { HEADER, row, tempDir } from './helpers.js';

const run = promisify(execFile);
const script = fileURLToPath(new URL('../damage-data.js', import.meta.url));
const dataFile = (ending) => fileURLToPath(new URL(`../../data/${CLIP.name}${ending}`, import.meta.url));
const clean = await readFile(dataFile('.csv'), 'latin1');
const damage = (text, seed) => damageCsv(text, { seed, startUtc: CLIP.startUtc });

const linesOf = (csv) => csv.slice(0, -2).split('\r\n');
const timeOf = (line) => Date.parse(`${line.split(',')[1]}Z`);
const SEEDS = [20230101, 0, 1, 2, 3, 4, 5, 6, 7, 8];
const runs = SEEDS.map((seed) => ({ seed, ...damage(clean, seed) }));

// Undoes the listed changes using only the damaged file and the list.
function undo(csv, planted) {
  const lines = linesOf(csv).map((text, i) => ({ text, number: i + 1 }));
  for (const { line, trueTime, writtenTime } of planted.wrongTimeZone.rows) {
    lines[line - 1].text = lines[line - 1].text.replace(writtenTime, trueTime);
  }
  const repeats = new Set(planted.repeatedRows.rows.map((r) => r.line));
  const restored = lines.filter((l) => !repeats.has(l.number)).map((l) => l.text);
  for (const { cleanLine, original } of planted.silentVessel.removedRows) {
    restored.splice(cleanLine - 1, 0, original.trimEnd());
  }
  return `${restored.join('\r\n')}\r\n`;
}

test('undoing the listed changes gives back the clean file exactly, for every seed', () => {
  for (const { seed, csv, planted } of runs) assert.ok(undo(csv, planted) === clean, `seed ${seed}`);
});

test('the same seed gives the same result and another seed does not', () => {
  assert.deepEqual(damage(clean, 1), damage(clean, 1));
  assert.equal(new Set(runs.map((r) => r.csv)).size, SEEDS.length);
});

test('exactly 2% of rows are repeated, each an exact copy placed after its original', () => {
  for (const { csv, planted } of runs) {
    const lines = linesOf(csv);
    const { clean: before, removed, damaged } = planted.rows;
    const { rows } = planted.repeatedRows;
    assert.equal(rows.length, Math.round((before - removed) * 0.02));
    assert.equal(damaged, before - removed + rows.length);
    assert.equal(lines.length - 1, damaged);
    assert.equal(new Set(rows.map((r) => r.copyOfLine)).size, rows.length, 'no row is repeated twice');
    for (const { line, copyOfLine, mmsi } of rows) {
      assert.ok(line > copyOfLine);
      assert.equal(lines[line - 1], lines[copyOfLine - 1]);
      assert.ok(lines[line - 1].startsWith(`${mmsi},`));
    }
    assert.equal(lines.length - new Set(lines).size, rows.length, 'there are no unlisted repeats');
  }
});

test('one vessel is silent for at least 20 minutes, with reports on both sides', () => {
  for (const { csv, planted } of runs) {
    const { mmsi, silentFromUtc, silentUntilUtc, lastReportBeforeUtc, firstReportAfterUtc } = planted.silentVessel;
    const times = linesOf(csv).filter((l) => l.startsWith(`${mmsi},`)).map(timeOf);
    const from = Date.parse(silentFromUtc);
    const until = Date.parse(silentUntilUtc);
    assert.equal(until - from, 20 * 60_000);
    assert.ok(times.every((time) => time < from || time >= until));
    assert.equal(Math.max(...times.filter((time) => time < from)), Date.parse(lastReportBeforeUtc));
    assert.equal(Math.min(...times.filter((time) => time >= until)), Date.parse(firstReportAfterUtc));
    assert.ok(planted.silentVessel.removedRows.length > 0);
  }
});

test('a different vessel has every time moved by 5:30, and nothing in the file says so', () => {
  for (const { csv, planted } of runs) {
    const { mmsi, rows } = planted.wrongTimeZone;
    assert.notEqual(mmsi, planted.silentVessel.mmsi);
    const lines = linesOf(csv);
    assert.equal(lines[0], linesOf(clean)[0], 'the header is unchanged');
    for (const line of lines.slice(1)) {
      const hour = line.split(',')[1].slice(11, 13);
      assert.equal(['05', '06'].includes(hour), line.startsWith(`${mmsi},`));
    }
    const wrongLines = lines.flatMap((text, i) => (text.startsWith(`${mmsi},`) ? [i + 1] : []));
    assert.deepEqual(rows.map((r) => r.line), wrongLines, 'every wrong time is listed, repeated copies too');
    for (const { trueTime, writtenTime } of rows) {
      assert.equal(Date.parse(`${writtenTime}Z`) - Date.parse(`${trueTime}Z`), 330 * 60_000);
    }
  }
});

test('the seeds above include a repeated copy of a wrong-time row', () => {
  assert.ok(runs.some(({ planted }) => planted.wrongTimeZone.rows.some((r) => r.isRepeatedCopy)));
});

// Small made-up files, for rules that the real data does not always reach.
const reports = (mmsi, count, everyMinutes, speed) => Array.from({ length: count }, (_, i) => (
  row({ mmsi, speed, time: `2023-01-01T00:${String(i * everyMinutes).padStart(2, '0')}:00` }))).join('');

test('the silence is exactly 20 minutes, and 2% is counted after it is made', () => {
  const { planted } = damage(HEADER + reports('111111111', 60, 1) + reports('222222222', 20, 1), 1);
  assert.equal(planted.rows.removed, 20, 'the report at the end of the 20 minutes stays');
  assert.equal(planted.rows.repeatsAdded, 1, '2% of 60 rows, not of 80');
});

test('one vessel is never given both faults', () => {
  assert.throws(() => damage(HEADER + reports('111111111', 60, 1), 1), /No vessel is suitable for the time-zone fault/);
});

test('the wrong-time vessel needs at least 20 reports', () => {
  assert.throws(() => damage(HEADER + reports('111111111', 60, 1) + reports('222222222', 19, 3), 1), /time-zone fault/);
});

test('the silent vessel must be moving and must report often', () => {
  const stopped = reports('222222222', 60, 1, '0.0');
  const unknownSpeed = reports('333333333', 60, 1, '102.3');
  const rare = reports('444444444', 10, 6);
  for (let seed = 0; seed < 20; seed++) {
    const { planted } = damage(HEADER + stopped + unknownSpeed + rare + reports('111111111', 60, 1), seed);
    assert.equal(planted.silentVessel.mmsi, '111111111');
    assert.equal(planted.silentVessel.suitableVessels, 1);
  }
});

test('Indian time can move a report into the next day', () => {
  const evening = '2023-01-01T23:00:00';
  const at = (minute) => `2023-01-01T23:${String(minute).padStart(2, '0')}:00`;
  const vessel = (mmsi) => Array.from({ length: 30 }, (_, i) => row({ mmsi, time: at(i * 2) })).join('');
  const { planted } = damageCsv(HEADER + vessel('111111111') + vessel('222222222'), { seed: 1, startUtc: evening });
  assert.equal(planted.wrongTimeZone.rows[0].writtenTime, '2023-01-02T04:30:00');
});

test('files that cannot carry the faults are refused', () => {
  assert.throws(() => damage('', 1), /empty/);
  assert.throws(() => damage(HEADER + row(), 1), /No vessel is suitable for the silent fault/);
  assert.throws(() => damage(`${HEADER}broken\r\n`, 1), /unexpected row at line 2/);
});

test('seeds must be whole numbers in range', () => {
  for (const bad of [-1, 1.5, NaN, 2 ** 32]) assert.throws(() => createRandom(bad), /seed must be/);
});

test('the command rebuilds exactly the files saved in data/', async (t) => {
  const dir = await tempDir(t);
  await run(process.execPath, [script, '--out', dir]);
  for (const ending of ['.damaged.csv', '.planted-faults.json']) {
    const rebuilt = await readFile(join(dir, `${CLIP.name}${ending}`));
    assert.ok(rebuilt.equals(await readFile(dataFile(ending))), ending);
  }
});

test('the command refuses a bad seed', async () => {
  await assert.rejects(run(process.execPath, [script, '--seed', 'abc']), (err) => err.code === 1 && /whole number/.test(err.stderr));
});

test('the planted amounts are the ones in the brief', () => {
  assert.equal(RULES.repeatedShare, 0.02);
  assert.equal(RULES.silentMinutes, 20);
  assert.equal(RULES.shiftMinutes, 5 * 60 + 30);
});
