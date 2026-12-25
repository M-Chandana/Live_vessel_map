import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyMessage, EMPTY_VIEW } from '../src/replay/messages.js';

const range = { from: '2023-01-01T00:00:00Z', to: '2023-01-01T00:59:59Z' };
const time = (minute) => `2023-01-01T00:${String(minute).padStart(2, '0')}:00Z`;
const report = (mmsi, minute) => ({ mmsi, name: `SHIP ${mmsi}`, vesselType: 70, latitude: 29.5, longitude: -95 + minute / 100,
  speed: 5, course: 90, heading: null, reportedAt: time(minute) });
const clock = (minute, jump = 0) => ({ jump, at: time(minute), playing: true, rate: 1 });
const reports = (minute, list, jump) => ({ type: 'reports', reports: list, ...clock(minute, jump) });

const started = applyMessage(EMPTY_VIEW, {
  type: 'picture', range, imports: 1, vessels: [], ...clock(0),
  notShown: [{ mmsi: '1', name: 'SHIP 1', reason: 'notHeardYet' }, { mmsi: '9', name: null, reason: 'clockNotTrusted' }],
}, 0);

test('a vessel leaves the not-shown list when its first report arrives', () => {
  const view = applyMessage(started, reports(1, [report('1', 1)]), 0);
  assert.deepEqual([...view.vessels.keys()], ['1']);
  assert.deepEqual(view.notShown.map(({ mmsi }) => mmsi), ['9']);
  assert.equal(view.range, range);
  assert.equal(view.imports, 1);
});

test('a vessel stays exactly where it reported while time passes, and then goes out of date', () => {
  const heard = applyMessage(started, reports(1, [report('1', 1)]), 0);
  const later = applyMessage(heard, reports(7, []), 0).vessels.get('1');
  assert.deepEqual([later.latitude, later.longitude, later.reportedAt], [29.5, -94.99, time(1)]);
  assert.deepEqual([later.ageSeconds, later.status], [360, 'outOfDate']);
});

test('messages from before the latest jump change nothing', () => {
  for (const message of [
    reports(2, [report('1', 2)], 1),
    { type: 'state', ...clock(2, 1), playing: false },
    { type: 'picture', range: null, vessels: [], notShown: [], ...clock(2, 1) },
  ]) assert.equal(applyMessage(started, message, 2), started, message.type);
});

test('a picture replaces everything', () => {
  const heard = applyMessage(started, reports(1, [report('1', 1)]), 0);
  const view = applyMessage(heard, { type: 'picture', range: null, vessels: [], notShown: [], jump: 0, at: null, playing: false, rate: 1 }, 0);
  assert.equal(view.vessels.size, 0);
  assert.deepEqual([view.at, view.range], [null, null]);
});

test('a state message changes the controls but not the time of the picture', () => {
  const view = applyMessage(started, { type: 'state', ...clock(3), playing: false, rate: 10 }, 0);
  assert.deepEqual([view.playing, view.rate, view.at], [false, 10, time(0)]);
  assert.equal(view.vessels, started.vessels);
});
