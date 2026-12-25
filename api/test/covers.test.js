import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findBusiestTime } from '../src/imports/covers.js';

const row = (mmsi, time, mark = null) => ({ mmsi, reportedAt: `${time}Z`, mark });
const busiestTime = (...rows) => {
  const block = findBusiestTime(rows);
  return block && [block.from, block.to].map((time) => new Date(time).toISOString().slice(0, 19));
};

test('the time of a file runs from its first used row to its last', () => {
  assert.deepEqual(busiestTime(
    row('1', '2023-01-01T00:10:00', 'repeated'),
    row('2', '2023-01-01T00:40:00'), row('1', '2023-01-01T00:20:00'), row('1', '2023-01-01T00:55:00'),
    row('3', '2023-01-01T06:10:00', 'wrongTimeZone'),
  ), ['2023-01-01T00:20:00', '2023-01-01T00:55:00']);
});

test('one row with a wrong date does not count, not even in a file with one vessel', () => {
  const good = [row('1', '2023-01-01T00:20:00'), row('1', '2023-01-01T00:21:00')];
  assert.deepEqual(busiestTime(row('1', '2001-01-01T00:00:00'), ...good), ['2023-01-01T00:20:00', '2023-01-01T00:21:00']);
  assert.deepEqual(busiestTime(...good, row('1', '2101-01-01T00:00:00')), ['2023-01-01T00:20:00', '2023-01-01T00:21:00']);
});

test('in a file with breaks, the time with the most vessels counts, and not the one with the most rows', () => {
  const morning = [row('1', '2023-01-01T06:00:00'), row('1', '2023-01-01T06:01:00'), row('1', '2023-01-01T06:02:00')];
  const evening = [row('1', '2023-01-01T18:00:00'), row('2', '2023-01-01T18:30:00')];
  assert.deepEqual(busiestTime(...morning, ...evening), ['2023-01-01T18:00:00', '2023-01-01T18:30:00']);
});

test('a file without a used row has no time', () => {
  assert.equal(busiestTime(row('1', '2023-01-01T00:10:00', 'wrongTimeZone')), null);
  assert.equal(busiestTime(), null);
});
