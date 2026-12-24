import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapLink, readMapAddress } from '../src/text/links.js';

const from = '2023-01-01T00:20:17Z';
const to = '2023-01-01T00:41:28Z';
const link = (fault) => readMapAddress(new URL(mapLink({ mmsi: '367683020', ...fault }), 'http://localhost').search);

test('a silent vessel is shown just before it came back', () => {
  assert.deepEqual(link({ type: 'silentVessel', from, to }), { vessel: '367683020', at: '2023-01-01T00:41:27Z', badTime: false });
});

test('a vessel that stopped is shown well after its last report', () => {
  assert.equal(link({ type: 'stoppedReporting', from, to: null }).at, '2023-01-01T00:35:17Z');
});

test('repeated rows are shown at the first of them', () => {
  assert.equal(link({ type: 'repeatedRows', from, to }).at, from);
});

test('a wrong clock gives no time, because its times are the ones that are wrong', () => {
  assert.deepEqual(link({ type: 'wrongTimeZone', from, to }), { vessel: '367683020', at: null, badTime: false });
});

test('an address with an unreadable time says so', () => {
  assert.deepEqual(readMapAddress('?vessel=1&at=soon'), { vessel: '1', at: null, badTime: true });
  assert.deepEqual(readMapAddress(''), { vessel: null, at: null, badTime: false });
});
