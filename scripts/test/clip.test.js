import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipCsv } from '../lib/clip.js';
import { CLIP } from '../lib/config.js';
import { parseUtc } from '../lib/time.js';
import { HEADER, row } from './helpers.js';

const clip = (...rows) => clipCsv(HEADER + rows.join(''), CLIP);
const good = row();

test('times are read as UTC', () => {
  assert.equal(parseUtc('2023-01-01T00:40:00'), Date.UTC(2023, 0, 1, 0, 40));
});

test('impossible or badly written times are refused', () => {
  for (const bad of [
    '', 'yesterday', '2023-02-30T00:00:00', '2023-13-01T00:00:00', '2023-01-01T24:00:00', '2023-01-01T00:60:00',
    '2023-01-01 00:00:00', '2023-01-01T00:00', '2023-01-01T00:00:00Z', '2023-01-01T00:00:00+05:30', ' 2023-01-01T00:00:00',
  ]) assert.equal(parseUtc(bad), null, `"${bad}"`);
  assert.notEqual(parseUtc('2024-02-29T00:00:00'), null, 'a real leap day is accepted');
});

test('the area includes its edges and nothing beyond them', () => {
  const edges = [row({ lat: '29.20000' }), row({ lat: '29.9' }), row({ lon: '-95.3' }), row({ lon: '-94.50000' })];
  const beyond = [row({ lat: '29.19999' }), row({ lat: '29.90001' }), row({ lon: '-95.30001' }), row({ lon: '-94.49999' })];
  const { csv, counts } = clip(...edges, ...beyond);
  assert.equal(csv, HEADER + edges.join(''));
  assert.deepEqual(counts.outside, { areaOnly: 4, hourOnly: 0, areaAndHour: 0 });
});

test('the hour includes its start but not its end', () => {
  const inside = [row({ time: '2023-01-01T00:00:00' }), row({ time: '2023-01-01T00:59:59' })];
  const outside = [row({ time: '2022-12-31T23:59:59' }), row({ time: '2023-01-01T01:00:00' }), row({ time: '2023-01-02T00:30:00' })];
  const { csv, counts } = clip(...outside, ...inside);
  assert.equal(csv, HEADER + inside.join(''));
  assert.equal(counts.outside.hourOnly, 3);
});

test('rows out of time order are all found and keep their order', () => {
  const late = row({ time: '2023-01-01T00:50:00' });
  const nextHour = row({ time: '2023-01-01T01:30:00' });
  const early = row({ time: '2023-01-01T00:05:00' });
  const { csv, firstTime, lastTime } = clip(late, nextHour, nextHour, early);
  assert.equal(csv, HEADER + late + early);
  assert.equal(firstTime, '2023-01-01T00:05:00');
  assert.equal(lastTime, '2023-01-01T00:50:00');
});

test('bad rows are set aside with their reason, line and original text', () => {
  const bad = {
    'wrong number of columns': 'only,three,fields\r\n',
    'unreadable time': row({ time: '2023-02-30T00:00:00' }),
    'unreadable position': row({ lat: '' }),
    'position outside the globe': row({ lat: '91.0' }),
    'line break inside a value': row({ name: '"TWO\r\nLINES"' }),
  };
  const { counts, rejects } = clip(good, ...Object.values(bad));
  assert.equal(counts.recordsRead, 6);
  assert.equal(counts.kept, 1);
  assert.equal(counts.setAside.total, 5);
  assert.deepEqual(rejects, Object.entries(bad).map(([reason, original], i) => ({ line: i + 3, reason, original })));
});

test('a longitude outside the globe is set aside too', () => {
  const { counts } = clip(good, row({ lon: '-181.0' }));
  assert.deepEqual(counts.setAside.byReason, { 'position outside the globe': 1 });
});

test('stray quotes never hide good rows', () => {
  const stray = row({ name: '"STRAY' });
  // Two stray quotes join the rows between them. All of that text must be set aside, not lost.
  const joined = stray + good + good + row({ name: '"STRAY' });
  const { csv, rejects } = clip(good, joined, good);
  assert.equal(csv, HEADER + good + good);
  assert.equal(rejects.map((r) => r.original).join(''), joined);
  // One stray quote near the end would swallow every row after it.
  assert.throws(() => clip(good, stray, good, good), /line 3 never ends/);
});

test('unusual values are kept unchanged and counted', () => {
  const odd = row({ mmsi: '3669881', name: 'BIG "D"' });
  const { csv, counts } = clip(good, good, odd);
  assert.equal(csv, HEADER + good + good + odd);
  assert.equal(counts.exactRepeatsInKept, 1);
  assert.equal(counts.oddMmsiInKept, 1);
  assert.equal(counts.notAvailableInKept.Heading, 3);
});

test('a cut-off last row is never used, even when it looks valid', () => {
  const half = good.slice(0, -2);
  const { csv, counts, cutOffText } = clip(good, half);
  assert.equal(csv, HEADER + good);
  assert.equal(counts.recordsRead, 1);
  assert.equal(cutOffText, half);
});

test('a missing column or an empty result stops the run', () => {
  assert.throws(() => clipCsv(HEADER.replace('LAT', 'LATITUDE') + good, CLIP), /missing these columns: LAT/);
  assert.throws(() => clipCsv('', CLIP), /no complete header/);
  assert.throws(() => clip(row({ lat: '10.0' })), /No records were found/);
});
