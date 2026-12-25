import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSeconds, clockText, dateText, keepInRange, momentText, openingTime, readJump, readTime } from '../src/text/time.js';

const range = { from: '2023-01-01T00:00:00Z', to: '2023-01-01T00:59:59Z' };
const at = '2023-01-01T00:10:00Z';

test('times are shown in UTC, whatever zone the computer uses', () => {
  assert.equal(clockText('2023-01-01T00:40:07Z'), '00:40:07');
  assert.equal(dateText('2023-01-01T23:59:59Z'), '1 January 2023');
  assert.equal(addSeconds('2023-01-01T23:59:59Z', 1), '2023-01-02T00:00:00Z');
});

test('the day is written only if the data covers more than one', () => {
  assert.equal(momentText(at, range), '00:10:00');
  assert.equal(momentText(at, { ...range, to: '2023-01-02T00:10:00Z' }), '00:10:00 on 1 January');
});

test('a full time is read as UTC, with or without the Z', () => {
  for (const text of ['2023-01-01T00:40:00Z', '2023-01-01T00:40:00', '2023-01-01 00:40', ' 2023-01-01T00:40Z ']) {
    assert.equal(readTime(text), '2023-01-01T00:40:00Z', text);
  }
  for (const text of ['', 'soon', '2023-02-30T00:00:00Z', '2023-01-01']) assert.equal(readTime(text), null, text);
});

test('a time of day is read as a time within the data', () => {
  assert.deepEqual(readJump('00:40', { at, range }), { time: '2023-01-01T00:40:00Z' });
  assert.deepEqual(readJump(' 0:40:30 ', { at, range }), { time: '2023-01-01T00:40:30Z' });
  assert.deepEqual(readJump('2023-01-01T00:20', { at, range }), { time: '2023-01-01T00:20:00Z' });
});

test('a time of day stays on the day shown, or moves to a day that has it', () => {
  const night = { from: '2023-01-01T23:00:00Z', to: '2023-01-03T01:00:00Z' };
  assert.equal(readJump('12:00', { at: '2023-01-01T23:30:00Z', range: night }).time, '2023-01-02T12:00:00Z');
  assert.equal(readJump('00:30', { at: '2023-01-03T00:10:00Z', range: night }).time, '2023-01-03T00:30:00Z');
});

test('a time that cannot be used gives a message', () => {
  for (const text of ['', 'abc', '24:00', '00:60', '4']) {
    assert.match(readJump(text, { at, range }).error, /Type a time such as 00:40/, text);
  }
  assert.match(readJump('05:30', { at, range }).error, /covers 00:00:00 to 00:59:59 UTC on 1 January 2023/);
  assert.match(readJump('2024-01-01T00:20', { at, range }).error, /covers/);
});

test('a time outside the data moves to the nearest end', () => {
  assert.equal(keepInRange('2022-01-01T00:00:00Z', range), range.from);
  assert.equal(keepInRange('2024-01-01T00:00:00Z', range), range.to);
  assert.equal(keepInRange(at, range), at);
  assert.equal(keepInRange(at, null), at);
});

test('a recording opens 10 minutes after its start, or at the end if it is shorter', () => {
  assert.equal(openingTime(range), '2023-01-01T00:10:00Z');
  assert.equal(openingTime({ from: range.from, to: '2023-01-01T00:04:00Z' }), '2023-01-01T00:04:00Z');
});
