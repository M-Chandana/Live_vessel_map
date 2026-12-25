// The signs of the vessels as small 3D models. Each is made of flat faces, like a paper model, and is
// seen from above and a little from the south. Nothing here draws: map/shipMarker.js paints them on
// the map, and components/Mark.jsx on the rest of the page, so that both always look the same.
import { COLOURS } from './colours.js';

// A corner is [x, y, z] in pixels: to the right, down the page, and up into the air. The corners of a
// face go round clockwise for someone who can see it.
const LIGHT = [-0.6, 0.25, 0.76]; // Where the light comes from: the left, the front and above.
const DARKEST = 0.4; // How much of a colour is left on a face without light.
const EDGE_WIDTH = 2.4; // Of the dark edge, so that a sign can be seen on any background.
const SEAM_WIDTH = 0.4; // Closes the gaps between the faces.
export const REACH = 24; // No sign goes further from its middle, not even a ship with its wake.

// Colours are [red, green, blue] here, so that they can be mixed.
const [MOVING, STILL, OUT_OF_DATE, EDGE, INK] = [COLOURS.moving, COLOURS.still, COLOURS.outOfDate, COLOURS.edge, COLOURS.ink]
  .map((colour) => [1, 3, 5].map((start) => parseInt(colour.slice(start, start + 2), 16)));
const mix = (colour, other, share) => colour.map((part, i) => part + (other[i] - part) * share);

const mirrored = (corners) => corners.map(([x, y, z]) => [-x, y, z]).reverse();
const raised = (outline, z) => outline.map(([x, y]) => [x, y, z]);
const circle = (radius, corners = 20) => Array.from({ length: corners }, (_, i) => {
  const angle = (i / corners) * 2 * Math.PI;
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
});

// The walls between two outlines with the same number of corners, one above the other.
const walls = (bottom, top, colour) => bottom.map((corner, i) => {
  const next = (i + 1) % bottom.length;
  return { corners: [corner, bottom[next], top[next], top[i]], colour };
});
const solid = (bottom, top, colour) => [...walls(bottom, top, colour), { corners: top, colour }];

// A ship with its bow up the page. A wake shows that it moves. The bridge and the wake are a lighter
// tone of the same colour, because in a full harbour the colour is what tells the kinds apart.
const SIDE = [[2.6, -8.5], [4, -3], [4.3, 2], [4, 8], [3, 11.5]];
const DECK = [[0, -13], ...SIDE, ...mirrored(SIDE)];
const WATERLINE = DECK.map(([x, y]) => [x * 0.7, y * 0.86]);
const BRIDGE = [[-2.6, 3.6], [2.6, 3.6], [2.6, 8.4], [-2.6, 8.4]];
const WAKE = raised([[2.4, 9], [9.4, 21.5], [7.8, 22.2], [0.8, 11.5]], 0);

const ship = (colour) => [
  ...solid(raised(WATERLINE, 0), raised(DECK, 4), colour),
  ...solid(raised(BRIDGE, 4), raised(BRIDGE, 8.5), mix(colour, INK, 0.7)),
];
const SHIPS = {
  moving: [...[WAKE, mirrored(WAKE)].map((corners) => ({ corners, colour: mix(MOVING, INK, 0.65), isWater: true })), ...ship(MOVING)],
  still: ship(STILL),
};

// Without a direction, a sign that points nowhere. The ring is hollow, because nobody knows whether
// the vessel is still there.
const TIP = [0, 0, 10];
const [OUTER, INNER] = [circle(7), circle(4.1).reverse()];
const ROUND = {
  moving: solid(raised(circle(7.5, 4), 0), [TIP, TIP, TIP, TIP], MOVING),
  still: solid(raised(circle(5.8), 0), raised(circle(5.8), 2.5), STILL),
  outOfDate: [
    { corners: raised(circle(4.1), 0), colour: EDGE },
    ...walls(raised(INNER, 0), raised(INNER, 3), OUT_OF_DATE),
    ...walls(raised(OUTER, 0), raised(OUTER, 3), OUT_OF_DATE),
    { corners: raised(OUTER, 3), hole: raised(INNER, 3), colour: OUT_OF_DATE },
  ],
};

// What to paint for a sign, from back to front: { lines, colour, width }. `lines` are outlines of
// [x, y], to fill with the colour and to go around with a line of that width. `direction` is in
// degrees, or null if it is not known.
export function piecesOf(mark, direction) {
  const model = (direction === null ? ROUND : SHIPS)[mark];
  const pieces = model.flatMap(({ corners, hole, colour, isWater }) => {
    const turned = turn(corners, direction ?? 0);
    const outline = seen(turned);
    if (areaOf(outline) < 0.01) return []; // Seen from behind.
    return [{ lines: hole ? [outline, seen(hole)] : [outline], colour: lit(colour, turned), width: SEAM_WIDTH, isWater }];
  });
  const water = pieces.filter(({ isWater }) => isWater);
  const solids = pieces.filter(({ isWater }) => !isWater);
  const edge = { lines: solids.flatMap(({ lines }) => lines), colour: COLOURS.edge, width: EDGE_WIDTH };
  return [...water, edge, ...solids];
}

function turn(corners, degrees) {
  const angle = (degrees * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return corners.map(([x, y, z]) => [x * cos - y * sin, x * sin + y * cos, z]);
}

// What is higher is drawn further up the page. That is all it takes to look at it from the south.
const seen = (corners) => corners.map(([x, y, z]) => [x, y - z]);

// Above 0 if the corners go round clockwise.
function areaOf(outline) {
  return outline.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = outline[(i + 1) % outline.length];
    return sum + (x * nextY - nextX * y) / 2;
  }, 0);
}

// The more a face is turned to the light, the brighter it is. The top has the full colour.
function lit(colour, [a, b, c]) {
  const [u, v] = [b, c].map((corner) => corner.map((value, i) => value - a[i]));
  const outward = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const light = outward.reduce((sum, value, i) => sum + value * LIGHT[i], 0) / Math.hypot(...outward);
  const share = DARKEST + (1 - DARKEST) * Math.min(1, Math.max(0, light / LIGHT[2]));
  return `rgb(${colour.map((part) => Math.round(part * share)).join()})`;
}
