import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupFaults } from '../src/faults/groups.js';
import { countRows, filterRows, vesselRows } from '../src/map/vesselRows.js';

const vessels = new Map([
  ['3', { mmsi: '3', name: 'ZULU', status: 'current', ageSeconds: 30 }],
  ['2', { mmsi: '2', name: null, status: 'current', ageSeconds: 30 }],
  ['1', { mmsi: '1', name: 'ALPHA', status: 'outOfDate', ageSeconds: 720 }],
]);
const rows = vesselRows(vessels, [{ mmsi: '566969000', name: 'THOR FEARLESS', reason: 'clockNotTrusted' }]);

test('the list has every vessel by name, with those without a name last', () => {
  assert.deepEqual(rows.map(({ mmsi }) => mmsi), ['1', '566969000', '3', '2']);
  assert.deepEqual(rows.map(({ note }) => note), ['12 min old', 'clock not trusted', 'under 1 min old', 'under 1 min old']);
  assert.deepEqual(countRows(rows), { all: 4, current: 2, outOfDate: 1, notShown: 1 });
});

test('the list can be searched by name or number and filtered by status', () => {
  const find = (status, search) => filterRows(rows, { status, search }).map(({ mmsi }) => mmsi);
  assert.deepEqual(find('all', ' thor '), ['566969000']);
  assert.deepEqual(find('all', '9000'), ['566969000']);
  assert.deepEqual(find('current', ''), ['3', '2']);
  assert.deepEqual(find('current', 'thor'), []);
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
