import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLOURS } from '../src/map/colours.js';
import { piecesOf, REACH } from '../src/map/shapes.js';

const SIGNS = [['moving', 40], ['moving', null], ['still', 40], ['still', null], ['outOfDate', null]];
const written = (colour) => `rgb(${[1, 3, 5].map((start) => parseInt(colour.slice(start, start + 2), 16)).join()})`;
const pieceOf = (mark, direction) => piecesOf(mark, direction).find(({ colour }) => colour === written(COLOURS[mark]));
const farthest = (corners) => Math.max(...corners.map(([x, y]) => Math.hypot(x, y)));

test('a ship points where the vessel said, all around the compass', () => {
  for (const mark of ['moving', 'still']) for (let degrees = 0; degrees < 360; degrees += 15) {
    const deck = pieceOf(mark, degrees).lines[0].map(([x, y]) => [x, y + 4]); // The deck is 4 above the water.
    const [x, y] = deck.find((corner) => Math.hypot(...corner) === farthest(deck));
    const bow = (Math.atan2(x, -y) * 180) / Math.PI;
    assert.ok(Math.abs(((bow - degrees + 540) % 360) - 180) < 0.001, `${mark} ${degrees}: ${bow}`);
  }
});

test('each sign has the colour of its kind, and never that of another kind', () => {
  for (const [mark, direction] of SIGNS) {
    const colours = piecesOf(mark, direction).map(({ colour }) => colour);
    for (const kind of ['moving', 'still', 'outOfDate']) assert.equal(colours.includes(written(COLOURS[kind])), kind === mark, `${mark} ${direction} ${kind}`);
  }
});

test('without colours the kinds can still be told apart: a wake, no wake, and a hollow ring', () => {
  const reach = (mark, direction) => farthest(piecesOf(mark, direction).flatMap(({ lines }) => lines.flat()));
  assert.ok(reach('moving', 0) > 20 && reach('still', 0) < 18, `${reach('moving', 0)} and ${reach('still', 0)}`);
  assert.deepEqual(SIGNS.map((sign) => pieceOf(...sign).lines.length), [1, 1, 1, 1, 2], 'only the ring has a hole');
});

test('without a direction the sign points nowhere', () => {
  for (const [mark, direction] of SIGNS.filter(([, given]) => given === null)) {
    const across = piecesOf(mark, direction).flatMap(({ lines }) => lines.flat()).map(([x]) => x);
    assert.ok(Math.abs(Math.max(...across) + Math.min(...across)) < 0.001, mark);
  }
});

test('no sign is larger than its picture', () => {
  for (let degrees = 0; degrees < 360; degrees++) for (const mark of ['moving', 'still']) {
    for (const { lines, width } of piecesOf(mark, degrees)) assert.ok(Math.max(...lines.flat(2).map(Math.abs)) + width / 2 < REACH, `${mark} ${degrees}`);
  }
});
