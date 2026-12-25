import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countFleet } from '../src/map/fleet.js';
import { explainFleet, explainRows } from '../src/text/explain.js';

const vessel = (mmsi, speed, ageSeconds = 30) => [mmsi, { mmsi, speed, ageSeconds, status: ageSeconds > 300 ? 'outOfDate' : 'current' }];
const vessels = new Map([vessel('1', 8), vessel('2', 0), vessel('3', null), vessel('4', 8, 900), vessel('5', null, 1700)]);
const notShown = [{ mmsi: '6', reason: 'notHeardYet' }, { mmsi: '7', reason: 'notHeardYet' }, { mmsi: '8', reason: 'clockNotTrusted' }];
const at = '2023-01-01T00:40:00Z';
const fleet = countFleet({ at, vessels, notShown });

test('each vessel is counted once, under its own kind', () => {
  assert.deepEqual(fleet, {
    all: 8, onMap: 5, moving: 1, still: 2, outOfDate: 2, notShown: 3,
    withoutSpeed: 1, oldestSeconds: 1700, notHeardYet: 2, wrongClock: 1,
  });
  assert.equal(fleet.moving + fleet.still + fleet.outOfDate + fleet.notShown, fleet.all);
});

test('without vessels every number is 0, and without a time nothing is known', () => {
  const empty = { vessels: new Map(), notShown: [] };
  assert.ok(Object.values(countFleet({ ...empty, at })).every((count) => count === 0));
  assert.equal(countFleet({ ...empty, at: null }), null);
});

test('the explanations use the numbers of the tiles', () => {
  const text = Object.fromEntries(Object.entries(explainFleet(fleet)).map(([kind, paragraphs]) => [kind, paragraphs.join(' ')]));
  assert.match(text.all, /1 moving \+ 2 not moving \+ 2 out of date \+ 3 not shown = 8\./);
  assert.match(text.still, /Without a speed in the report: 1\./);
  assert.match(text.outOfDate, /The oldest of these positions is 28 min old\./);
  assert.match(text.notShown, /Not heard yet at this time: 2\. Clock not trusted: 1\./);
  assert.doesNotMatch(explainFleet({ ...fleet, withoutSpeed: 0 }).still.join(' '), /Without a speed/);
  assert.doesNotMatch(explainFleet({ ...fleet, outOfDate: 0 }).outOfDate.join(' '), /oldest/);
});

test('the explanation of the rows adds up in words too', () => {
  const text = explainRows({ loaded: 22316, used: 21824, marked: 492, repeated: 438, wrongClock: 54, unreadable: 0 }).join(' ');
  assert.match(text, /22,316 loaded = 21,824 used \+ 492 marked\./);
  assert.match(text, /438 exact copies, 54 with a wrong clock, and 0 that cannot be read/);
});
