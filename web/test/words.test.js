import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ageText, compassText, countText, degreesText, directionOf, exactAgeText, kmText, markOf, markText, nameText, reasonText, speedText, vesselTypeText,
} from '../src/text/words.js';

test('ages are short and never rounded up', () => {
  assert.deepEqual([0, 59, 60, 359, 3599, 3600, 7320].map(ageText),
    ['under 1 min', 'under 1 min', '1 min', '5 min', '59 min', '1 h 0 min', '2 h 2 min']);
  assert.deepEqual([5, 372, 7320].map(exactAgeText), ['5 s', '6 min 12 s', '2 h 2 min']);
});

test('what a ship did not say is "not known", and zero is a real value', () => {
  assert.equal(speedText(null), 'not known');
  assert.equal(speedText(0), '0 knots');
  assert.equal(degreesText(null), 'not known');
  assert.equal(degreesText(0), '0°');
  assert.deepEqual([null, undefined, 0].map(vesselTypeText), ['not known', 'not known', 'not known']);
  assert.equal(nameText(null), 'Name not known');
  assert.equal(countText(null), '–');
  assert.equal(countText(0), '0');
});

test('speeds and directions are also given in everyday words', () => {
  assert.deepEqual([0, 0.5, 6.5, 12].map(kmText), ['about 0 km/h', 'about 1 km/h', 'about 12 km/h', 'about 22 km/h']);
  assert.deepEqual([0, 22, 23, 40, 90, 180, 270, 337, 338, 360].map(compassText),
    ['north', 'north', 'north-east', 'north-east', 'east', 'south', 'west', 'north-west', 'north', 'north']);
});

test('vessel types are words', () => {
  assert.deepEqual([31, 52, 70, 89, 60, 57].map(vesselTypeText), ['Towing', 'Tug', 'Cargo', 'Tanker', 'Passenger', 'Other (code 57)']);
});

test('reasons are plain words', () => {
  assert.equal(reasonText('clockNotTrusted'), 'clock not trusted');
  assert.equal(reasonText('notHeardYet'), 'not heard yet');
});

test('a direction is given only for a moving vessel that said where it is going', () => {
  assert.equal(directionOf({ speed: 8, course: 0, heading: 90 }), 0);
  assert.equal(directionOf({ speed: 8, course: null, heading: 90 }), null, 'its bow can point another way');
  assert.equal(directionOf({ speed: 8, course: null, heading: null }), null);
  assert.equal(directionOf({ speed: 0.1, course: 45, heading: 90 }), null);
  assert.equal(directionOf({ speed: null, course: 45, heading: 90 }), null);
});

test('only the speed says whether a vessel moves, and without one nobody knows', () => {
  const vessel = (speed, course = null) => ({ status: 'current', speed, course, heading: null });
  assert.deepEqual([vessel(12.5), vessel(0.5), vessel(0.4, 90), vessel(null, 90)].map(markText), ['Moving', 'Moving', 'Not moving', 'Speed not known']);
  assert.equal(markText({ ...vessel(12.5), status: 'outOfDate' }), 'Out of date');
  assert.equal(markOf({ reason: 'notHeardYet' }), 'notShown');
});
