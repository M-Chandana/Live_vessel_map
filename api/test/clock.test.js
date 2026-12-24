import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findWrongClocks } from '../src/faults/clock.js';

const START = Date.parse('2023-01-01T00:00:00Z');
const MINUTE = 60_000;
const reports = (mmsi, minutes) => minutes.map((m) => ({ mmsi, reportedAt: new Date(START + m * MINUTE).toISOString() }));
const every = (from, to, step = 5) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const normal = ['1', '2', '3'].flatMap((mmsi) => reports(mmsi, every(0, 59)));
const found = (...rows) => [...findWrongClocks([...normal, ...rows.flat()])];

test('a vessel exactly 5:30 ahead is found, and the others are not', () => {
  assert.deepEqual(found(reports('9', every(330, 389))), ['9']);
  assert.deepEqual(found(), []);
});

test('other differences are not mistaken for Indian time', () => {
  for (const hours of [2, 4, 7, 8, -5.5]) assert.deepEqual(found(reports('9', every(hours * 60, hours * 60 + 59))), [], `${hours} hours`);
});

test('every report must be shifted, and at least 3 are needed', () => {
  assert.deepEqual(found(reports('9', [10, 340, 350, 360])), []);
  assert.deepEqual(found(reports('9', [340, 350])), []);
  assert.deepEqual(found(reports('9', [340, 350, 360])), ['9']);
});

test('up to 10 minutes outside the main block is allowed', () => {
  // The main block runs from minute 0 to 55, so shifted reports may run from 320 to 395.
  assert.deepEqual(found(reports('9', [320, 350, 395])), ['9']);
  assert.deepEqual(found(reports('9', [319, 350, 395])), []);
  assert.deepEqual(found(reports('9', [320, 350, 396])), []);
});

test('nothing is guessed when no block of time holds most vessels, or the file covers a long period', () => {
  assert.deepEqual([...findWrongClocks([...reports('1', every(0, 59)), ...reports('2', every(330, 389))])], []);
  assert.deepEqual([...findWrongClocks(['1', '2', '3'].flatMap((m) => reports(m, every(0, 1439))).concat(reports('9', every(330, 389))))], []);
  assert.deepEqual([...findWrongClocks([])], []);
});

test('a file with very many separate times is still checked quickly', () => {
  const started = performance.now();
  findWrongClocks(reports('1', every(0, 40_000 * 60, 60)));
  assert.ok(performance.now() - started < 1000);
});

test('copies of one report are not extra evidence', () => {
  assert.deepEqual(found(reports('9', [340, 340, 340])), []);
  assert.deepEqual(found(reports('9', [340, 340, 350, 360])), ['9']);
});
