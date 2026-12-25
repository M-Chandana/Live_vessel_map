import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupFaults, groupLimits } from '../src/faults/groups.js';
import { filterRows, vesselRows } from '../src/map/vesselRows.js';

const vessels = new Map([
  ['3', { mmsi: '3', name: 'ZULU', status: 'current', speed: 8, course: 90, heading: null, ageSeconds: 30 }],
  ['2', { mmsi: '2', name: null, status: 'current', speed: 0, course: 90, heading: null, ageSeconds: 30 }],
  ['1', { mmsi: '1', name: 'ALPHA', status: 'outOfDate', speed: 8, course: 90, heading: null, ageSeconds: 720 }],
]);
const rows = vesselRows(vessels, [{ mmsi: '566969000', name: 'THOR FEARLESS', reason: 'clockNotTrusted' }]);

test('the list has every vessel by name, with those without a name last', () => {
  assert.deepEqual(rows.map(({ mmsi }) => mmsi), ['1', '566969000', '3', '2']);
  assert.deepEqual(rows.map(({ note }) => note), ['12 min ago', 'clock not trusted', 'under 1 min ago', 'under 1 min ago']);
});

test('the list can be searched by name or number and filtered by kind', () => {
  const find = (kind, search) => filterRows(rows, { kind, search }).map(({ mmsi }) => mmsi);
  assert.deepEqual(find('all', ' thor '), ['566969000']);
  assert.deepEqual(find('all', '9000'), ['566969000']);
  assert.deepEqual(find('moving', ''), ['3']);
  assert.deepEqual(find('still', ''), ['2']);
  assert.deepEqual(find('outOfDate', ''), ['1'], 'its last speed says nothing about now');
  assert.deepEqual(find('moving', 'thor'), []);
});

test('faults are grouped by type, planted ones first, and stopped vessels come last', () => {
  const groups = groupFaults([
    { id: 1, type: 'stoppedReporting', planted: null },
    { id: 2, type: 'silentVessel', planted: false },
    { id: 3, type: 'silentVessel', planted: true },
  ]);
  assert.deepEqual(groups.map(({ type }) => type), ['repeatedRows', 'silentVessel', 'wrongTimeZone', 'stoppedReporting']);
  assert.deepEqual(groups[1].faults.map(({ id }) => id), [3, 2]);
});

test('silences are counted one by one, and for other faults each vessel counts once', () => {
  const [repeated, silent, wrongClock] = groupFaults([
    { id: 1, type: 'repeatedRows', mmsi: '1' },
    { id: 2, type: 'silentVessel', mmsi: '1' },
    { id: 3, type: 'silentVessel', mmsi: '1' },
  ]);
  assert.deepEqual([repeated.count, repeated.unit], [1, 'vessel']);
  assert.deepEqual([silent.count, silent.unit], [2, 'silences']);
  assert.deepEqual([wrongClock.count, wrongClock.unit], [0, 'vessels']);
});

test('what the checks cannot find is put together by subject, and nothing is left out', () => {
  assert.deepEqual(groupLimits(['Silent vessel: a.', 'Repeated rows: b: c.', 'Silent vessel: d.', 'No subject here.']), [
    { subject: 'Silent vessel', texts: ['a.', 'd.'] },
    { subject: 'Repeated rows', texts: ['b: c.'] },
    { subject: 'Also', texts: ['No subject here.'] },
  ]);
});
