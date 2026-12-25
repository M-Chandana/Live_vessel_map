import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapLink, placeLink, readMapAddress } from '../src/text/links.js';

const from = '2023-01-01T00:20:17Z';
const to = '2023-01-01T00:41:28Z';
const link = (fault) => readMapAddress(new URL(mapLink({ mmsi: '367683020', ...fault }), 'http://localhost').search);

test('a silent vessel is shown just before it came back', () => {
  assert.deepEqual(link({ type: 'silentVessel', from, to }), { vessel: '367683020', at: '2023-01-01T00:41:27Z', area: null, badTime: false });
});

test('a vessel that stopped is shown well after its last report', () => {
  assert.equal(link({ type: 'stoppedReporting', from, to: null }).at, '2023-01-01T00:35:17Z');
});

test('repeated rows are shown at the first of them', () => {
  assert.equal(link({ type: 'repeatedRows', from, to }).at, from);
});

test('a wrong clock gives no time, because its times are the ones that are wrong', () => {
  assert.deepEqual(link({ type: 'wrongTimeZone', from, to }), { vessel: '367683020', at: null, area: null, badTime: false });
});

test('an address with an unreadable time says so', () => {
  assert.deepEqual(readMapAddress('?vessel=1&at=soon'), { vessel: '1', at: null, area: null, badTime: true });
  assert.deepEqual(readMapAddress(''), { vessel: null, at: null, area: null, badTime: false });
});

test('a link to a loaded file keeps its area, and opens it when most of its vessels have reported', () => {
  const area = { south: 40.4, west: -74.3, north: 40.9, east: -73.6 };
  const covers = { from: '2023-01-01T01:00:05Z', to: '2023-01-01T01:59:50Z', ...area };
  const { search } = new URL(placeLink(covers), 'http://localhost');
  assert.deepEqual(readMapAddress(search), { vessel: null, at: '2023-01-01T01:10:05Z', area, badTime: false });
});

test('an area that is not a place on the globe is ignored', () => {
  for (const area of ['', 'here', '1,2,3', '1,2,3,4,5', '1,2,x,4', '1,,3,4', '40,-74,91,-73', '40,-181,41,-73', '41,-74,40,-73']) {
    assert.equal(readMapAddress(`?area=${area}`).area, null, area);
  }
});
