import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bandPaths, nearestStep, scale } from '../src/overview/activity.js';
import { faultExamples } from '../src/overview/examples.js';
import { splitRows } from '../src/overview/splitRows.js';

const range = { from: '2023-01-01T00:00:00Z', to: '2023-01-01T00:02:00Z' };
const activity = [
  { at: '2023-01-01T00:00:00Z', moving: 0, notMoving: 0, outOfDate: 0 },
  { at: '2023-01-01T00:01:00Z', moving: 20, notMoving: 50, outOfDate: 10 },
  { at: '2023-01-01T00:02:00Z', moving: 10, notMoving: 60, outOfDate: 30 },
];

test('the bands of the chart stand on each other and end at the total', () => {
  const [old, moving, still] = bandPaths(activity, range, 100);
  assert.deepEqual([old.mark, moving.mark, still.mark], ['outOfDate', 'moving', 'still']);
  assert.equal(old.line, 'M0 100 L50 90 L100 70');
  assert.equal(moving.line, 'M0 100 L50 70 L100 60');
  assert.equal(still.line, 'M0 100 L50 20 L100 0');
  assert.equal(moving.area, 'M0 100 L50 70 L100 60 L100 70 L50 90 L0 100 Z', 'it closes along the band below');
});

test('the scale has a few round numbers and reaches the highest total', () => {
  assert.deepEqual(scale(672), [0, 200, 400, 600, 800]);
  assert.deepEqual(scale(3), [0, 1, 2, 3]);
  assert.deepEqual(scale(0), [0, 1]);
  for (let highest = 1; highest < 15_000; highest += 7) {
    const ticks = scale(highest);
    assert.ok(ticks.length <= 5 && ticks.at(-1) >= highest && ticks.every(Number.isInteger), `${highest}: ${ticks}`);
  }
});

test('pointing at the chart picks the closest step', () => {
  assert.equal(nearestStep(activity, '2023-01-01T00:01:29Z'), activity[1]);
  assert.equal(nearestStep(activity, '2023-01-01T00:01:31Z'), activity[2]);
});

test('every loaded row is either used or marked for one reason', () => {
  const faults = [{ type: 'repeatedRows', rows: 5 }, { type: 'repeatedRows', rows: 433 }, { type: 'wrongTimeZone', rows: 54 }, { type: 'silentVessel', rows: 0 }];
  const rows = splitRows({ rows: 22318, marked: 494 }, faults);
  assert.deepEqual(rows, { loaded: 22318, used: 21824, marked: 494, repeated: 438, wrongClock: 54, unreadable: 2 });
  assert.equal(rows.used + rows.repeated + rows.wrongClock + rows.unreadable, rows.loaded);
});

test('there is one example of each fault that was found, the most misleading first', () => {
  const fault = (id, type, more) => ({ id, type, rows: 0, from: '2023-01-01T00:20:17Z', to: '2023-01-01T00:41:28Z', planted: false, ...more });
  const examples = faultExamples([
    fault(1, 'repeatedRows', { rows: 1 }), fault(2, 'silentVessel'), fault(3, 'silentVessel', { planted: true }), fault(4, 'wrongTimeZone', { rows: 54 }), fault(5, 'stoppedReporting', { to: null }),
  ], range);
  assert.deepEqual(examples.map(({ type, count, fault: { id }, text }) => [type, count, id, text]), [
    ['wrongTimeZone', '1 vessel', 4, '54 reports are 5:30 ahead'],
    ['silentVessel', '2 silences', 3, 'silent 00:20:17 to 00:41:28'],
    ['stoppedReporting', '1 vessel', 5, 'last heard at 00:20:17'],
    ['repeatedRows', '1 vessel', 1, '1 exact copy'],
  ]);
  assert.deepEqual(faultExamples([], range), []);
});

test('a vessel that is listed twice counts as one vessel', () => {
  const [example] = faultExamples([
    { id: 1, type: 'stoppedReporting', mmsi: '1', name: 'A', from: range.from, to: null, rows: 0 },
    { id: 2, type: 'stoppedReporting', mmsi: '1', name: 'A', from: range.to, to: null, rows: 0 },
    { id: 3, type: 'stoppedReporting', mmsi: '2', name: 'B', from: range.to, to: null, rows: 0 },
  ], range);
  assert.equal(example.count, '2 vessels');
});
