import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTime, toUtc } from '../src/times.js';

const read = (text) => { const time = readTime(text); return time === null ? null : toUtc(time); };

test('times are read as UTC unless they name another zone', () => {
  for (const text of ['2023-01-01T00:40:00Z', '2023-01-01T00:40:00', '2023-01-01 00:40', '2023-01-01T00:40:00.999Z',
    '2023-01-01T06:10:00+05:30', '2023-01-01T06:10:00 05:30', '2022-12-31T18:40:00-06:00']) {
    assert.equal(read(text), '2023-01-01T00:40:00Z', text);
  }
});

test('anything else is refused', () => {
  for (const text of [undefined, '', 'noon', '00:40', '2023-02-30T00:00:00Z', '2023-01-01T25:00:00Z', '2023-01-01', '1672533600', '2023-01-01T00:40:00+99:00', '0000-01-01T00:00:00+05:30', '9999-12-31T23:00:00-05:30', ['a', 'b']]) {
    assert.equal(read(text), null, String(text));
  }
});
