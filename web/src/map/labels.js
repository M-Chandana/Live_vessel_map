// Chooses which labels to draw, so that none covers another label or a vessel, and so that it is
// always clear which vessel a label belongs to.

const LEFT = 12; // From the middle of a marker to the start of its label.
const SELECTED_LEFT = 24; // The same for the open vessel, which has a white ring around it.
const HALF_HEIGHT = 9;
const MARKER_RADIUS = 11; // Half a ship, but less than LEFT: no vessel is in the way of its own label.
const CROWDED = 12; // With another marker this near, a label could be read as belonging to that one.
export const labelLeft = (size, selected) => (selected ? SELECTED_LEFT : LEFT) * size;
export const labelWidth = (text) => text.length * 7;

// `items` are { id, x, y, text }, in pixels, with an empty text for no label. The label of the
// item called `first`, the open vessel, is always drawn. `size` is how large the markers are. Returns
// a Map from id to the text to draw.
export function placeLabels(items, first, size = 1) {
  const placed = new Map();
  const boxes = [];
  const radius = MARKER_RADIUS * size;

  function box({ id, x, y, text }) {
    const left = x + labelLeft(size, id === first);
    return { left, right: left + labelWidth(text), top: y - HALF_HEIGHT, bottom: y + HALF_HEIGHT };
  }
  const coversLabel = (a) => boxes.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
  const coversMarker = (a) => items.some(({ x, y }) =>
    x > a.left - radius && x < a.right + radius && y > a.top - radius && y < a.bottom + radius);
  const isCrowded = (item) => items.some((other) => other !== item && Math.hypot(other.x - item.x, other.y - item.y) < CROWDED * size);
  const place = (item, itsBox) => {
    boxes.push(itsBox);
    placed.set(item.id, item.text);
  };

  const chosen = items.find(({ id }) => id === first);
  if (chosen?.text) place(chosen, box(chosen));
  for (const item of items) {
    if (!item.text || item === chosen) continue;
    const itsBox = box(item);
    if (!coversLabel(itsBox) && !coversMarker(itsBox) && !isCrowded(item)) place(item, itsBox);
  }
  return placed;
}
