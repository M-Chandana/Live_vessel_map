import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeLabels } from '../src/map/labels.js';

const at = (id, x, y, text = '7 min old') => ({ id, x, y, text });
const drawn = (items, first) => [...placeLabels(items, first).keys()];

test('labels with room around them are all drawn', () => {
  assert.deepEqual(drawn([at('a', 0, 0), at('b', 200, 0), at('c', 0, 50), at('d', 400, 0, '')]), ['a', 'b', 'c']);
});

test('a label never covers another label or a vessel', () => {
  assert.deepEqual(drawn([at('a', 0, 0), at('b', 0, 14)]), ['a']);
  assert.deepEqual(drawn([at('a', 0, 0), at('b', 40, 0, '')]), []);
});

test('a vessel hidden behind another gets no label, because it would seem to be about the other one', () => {
  assert.deepEqual(drawn([at('a', 0, 0), at('b', -6, 0, '')]), []);
});

test('the selected vessel always has its label', () => {
  assert.deepEqual(drawn([at('a', 0, 0), at('b', 5, 5), at('c', 40, 5, '')], 'b'), ['b']);
});

test('the label of the selected vessel starts beyond the white ring, and no other label covers its end', () => {
  // The label of "a" goes from 24 to 87, and that of "b" starts 12 to the right of it.
  assert.deepEqual(drawn([at('a', 0, 0), at('b', 76, 14)], 'a'), ['a', 'b']);
  assert.deepEqual(drawn([at('a', 0, 0), at('b', 74, 14)], 'a'), ['a']);
});

test('on a close map the vessels are larger, so their labels need more room', () => {
  const items = [at('a', 0, 0), at('b', 40, 22, '')];
  assert.deepEqual([...placeLabels(items, null, 1).keys()], ['a']);
  assert.deepEqual([...placeLabels(items, null, 1.8).keys()], []);
});
