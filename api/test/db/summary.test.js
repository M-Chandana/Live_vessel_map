import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { isMoving } from '../../../shared/picture.js';
import { createPool } from '../../src/db.js';
import { importFile } from '../../src/imports/store.js';
import { migrate } from '../../src/migrate.js';
import { pictureAt } from '../../src/replay/positions.js';
import { stepsOf, summary } from '../../src/replay/summary.js';
import { dataFile, file, HEADER, row } from '../helpers.js';

const pool = createPool();
before(() => migrate(pool));
beforeEach(() => pool.query('TRUNCATE imports, vessels, positions, rejected_rows RESTART IDENTITY'));
after(() => pool.end());

async function sameAsMap(activity) {
  for (const { at, ...counts } of activity) {
    const { vessels } = await pictureAt(pool, Date.parse(at));
    const current = vessels.filter(({ status }) => status === 'current');
    const moving = current.filter(isMoving).length;
    assert.deepEqual(counts, { moving, notMoving: current.length - moving, outOfDate: vessels.length - current.length }, at);
  }
}

test('the chart shows the same numbers as the map at every step', async () => {
  await importFile(pool, { name: 'demo.csv', bytes: await dataFile('.damaged.csv') });
  const { activity, range, ...totals } = await summary(pool);
  assert.deepEqual(totals, { rows: 22316, marked: 492, vessels: 672 });
  assert.deepEqual([activity.length, activity[0].at, activity[40].at, activity.at(-1).at], [61, range.from, '2023-01-01T00:40:00Z', range.to]);
  await sameAsMap(activity);
});

test('reports in the same second and marked reports count as they do on the map', async () => {
  const at = (mmsi, minute, speed) => row({ mmsi, time: `2023-01-01T00:${minute}:00`, speed });
  await importFile(pool, file(HEADER + at('1', '00', 0) + at('1', '02', 8) + at('1', '02', 0) + at('3', '01', 8) + at('4', '09', 0)));
  await pool.query("UPDATE positions SET mark = 'wrongTimeZone' WHERE mmsi = '3'");
  const { activity } = await summary(pool);
  assert.deepEqual(activity.at(-1), { at: '2023-01-01T00:09:00Z', moving: 0, notMoving: 1, outOfDate: 1 });
  assert.deepEqual(activity[2], { at: '2023-01-01T00:02:00Z', moving: 0, notMoving: 1, outOfDate: 0 }, 'the later line of the file counts');
  await sameAsMap(activity);
});

test('the totals are the rows in the database, and loading a file again does not change them', async () => {
  const upload = file(HEADER + row({ mmsi: '1' }) + row({ mmsi: '1' }) + row({ mmsi: '2', lat: 'x' }));
  await importFile(pool, upload);
  const first = await summary(pool);
  assert.deepEqual([first.rows, first.marked, first.vessels], [3, 2, 1]);
  await importFile(pool, file(`${HEADER}${row({ mmsi: '1' })}${row({ mmsi: '1' })}${row({ mmsi: '2', lat: 'x' })}\n`));
  assert.deepEqual(await summary(pool), first);
});

test('without data there is nothing to draw', async () => {
  assert.deepEqual(await summary(pool), { rows: 0, marked: 0, vessels: 0, range: null, activity: [] });
});

test('a long recording has at most 61 steps, and one moment has one', () => {
  const from = Date.parse('2023-01-01T00:00:00Z');
  const month = stepsOf({ from, to: from + 31 * 24 * 60 * 60_000 });
  assert.ok(month.length <= 61 && month.length > 30, String(month.length));
  assert.equal(month.at(-1), from + 31 * 24 * 60 * 60_000);
  assert.deepEqual(stepsOf({ from, to: from }), [from]);
});
