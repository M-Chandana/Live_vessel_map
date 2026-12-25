import assert from 'node:assert/strict';
import { test } from 'node:test';
import { silencesOf, timeMarks } from '../src/map/timeline.js';

const hour = { from: '2023-01-01T00:00:00Z', to: '2023-01-01T00:59:59Z' };
const texts = (from, to) => timeMarks({ from, to }).map(({ text }) => text);

test('one hour has a mark every ten minutes', () => {
  assert.deepEqual(timeMarks(hour).map(({ at }) => at), [0, 600, 1200, 1800, 2400, 3000]);
  assert.deepEqual(texts(hour.from, hour.to), ['00:00', '00:10', '00:20', '00:30', '00:40', '00:50']);
});

test('marks are round times, few enough to read, and show the day over a long period', () => {
  assert.deepEqual(texts('2023-01-01T00:03:27Z', '2023-01-01T00:21:00Z'), ['00:05', '00:10', '00:15', '00:20']);
  assert.deepEqual(texts('2023-01-01T00:00:00Z', '2023-01-03T12:00:00Z').length <= 7, true);
  assert.deepEqual(texts('2023-01-01T00:00:00Z', '2023-01-03T01:00:00Z'), ['00:00', '12:00', '2 January', '12:00', '3 January']);
  assert.deepEqual(texts('2023-01-30T00:00:00Z', '2023-02-05T00:00:00Z').slice(0, 3), ['30 January', '31 January', '1 February']);
  assert.ok(timeMarks({ from: '2020-01-01T00:00:00Z', to: '2023-01-01T00:00:00Z' }).length <= 8);
  assert.deepEqual(texts(hour.from, hour.from), ['00:00']);
});

test('silences are placed where the fault report says, and other faults are left out', () => {
  const faults = [
    { id: 1, type: 'repeatedRows', from: hour.from, to: hour.to },
    { id: 2, type: 'silentVessel', from: '2023-01-01T00:20:17Z', to: '2023-01-01T00:41:28Z' },
    { id: 3, type: 'stoppedReporting', from: '2023-01-01T00:30:00Z', to: null, dataStopsAt: hour.to },
    { id: 4, type: 'wrongTimeZone', from: '2023-01-01T05:30:08Z', to: '2023-01-01T06:29:29Z' },
  ];
  assert.deepEqual(silencesOf(faults, hour).map(({ id, at, length }) => [id, at, length]), [[2, 1217, 1271], [3, 1800, 1799]]);
});

test('a vessel that stopped on the first of two days is not shown as silent on the second', () => {
  const range = { from: hour.from, to: '2023-01-03T00:59:59Z' };
  const [{ at, length }] = silencesOf([{ id: 1, type: 'stoppedReporting', from: '2023-01-01T00:30:00Z', to: null, dataStopsAt: hour.to }], range);
  assert.deepEqual([at, length], [1800, 1799]);
});

test('a silence never leaves the timeline', () => {
  const later = { from: '2023-01-01T00:30:00Z', to: hour.to };
  const [{ at, length }] = silencesOf([{ id: 1, type: 'silentVessel', from: '2023-01-01T00:20:00Z', to: '2023-01-01T00:45:00Z' }], later);
  assert.deepEqual([at, length], [0, 900]);
});
