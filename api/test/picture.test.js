import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advance, ageAt, trailLines } from '../../shared/picture.js';

const at = (minutes, seconds = 0) => new Date(Date.UTC(2023, 0, 1, 0, minutes, seconds)).toISOString().replace('.000', '');
const report = (minutes, latitude = minutes) => ({ mmsi: '1', name: 'A', latitude, longitude: 0, reportedAt: at(minutes) });

test('a position is out of date after more than 5 minutes', () => {
  assert.deepEqual(ageAt(at(0), at(5)), { ageSeconds: 300, status: 'current' });
  assert.deepEqual(ageAt(at(0), at(5, 1)), { ageSeconds: 301, status: 'outOfDate' });
});

test('a vessel with no new report stays where it was and grows older', () => {
  const first = advance(new Map(), [report(0)], at(0));
  const later = advance(first, [], at(20)).get('1');
  assert.deepEqual([later.latitude, later.ageSeconds, later.status], [0, 1200, 'outOfDate']);
  assert.equal(first.get('1').ageSeconds, 0, 'the earlier picture is not changed');
});

test('trails keep 10 minutes and are the same however the time was reached', () => {
  const reports = [0, 3, 6, 9, 12].map((m) => report(m));
  const inOneStep = advance(new Map(), reports, at(13));
  let inSteps = new Map();
  for (let m = 0; m <= 13; m++) inSteps = advance(inSteps, reports.filter((r) => r.reportedAt === at(m)), at(m));
  assert.deepEqual(inSteps, inOneStep);
  assert.deepEqual(inOneStep.get('1').trail.map(([latitude]) => latitude), [3, 6, 9, 12]);
});

test('a line stops where the vessel was silent for more than 5 minutes', () => {
  const trail = [0, 1, 6, 12, 13].map((m) => [m, 0, at(m)]);
  assert.deepEqual(trailLines(trail), [[[0, 0], [1, 0], [6, 0]], [[12, 0], [13, 0]]]);
  assert.deepEqual(trailLines([[0, 0, at(0)], [9, 0, at(9)]]), [], 'single points make no line');
});
