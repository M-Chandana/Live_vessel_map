// Chooses which labels to draw, so that none covers another label or a vessel, and so that it is
// always clear which vessel a label belongs to.

export const LABEL_LEFT = 12; // From the middle of the marker to the start of its label.
const HALF_HEIGHT = 9;
const MARKER_RADIUS = 7;
const CROWDED = 12; // With another marker this near, a label could be read as belonging to that one.
export const labelWidth = (text) => text.length * 7;

// `items` are { id, x, y, text }, in pixels, with an empty text for no label. The label of the
// item called `first` is always drawn. Returns a Map from id to the text to draw.
export function placeLabels(items, first) {
  const placed = new Map();
  const boxes = [];

  const box = ({ x, y, text }) => ({
    left: x + LABEL_LEFT,
    right: x + LABEL_LEFT + labelWidth(text),
    top: y - HALF_HEIGHT,
    bottom: y + HALF_HEIGHT,
  });
  const coversLabel = (a) => boxes.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
  const coversMarker = (a) => items.some(({ x, y }) =>
    x > a.left - MARKER_RADIUS && x < a.right + MARKER_RADIUS && y > a.top - MARKER_RADIUS && y < a.bottom + MARKER_RADIUS);
  const isCrowded = (item) => items.some((other) => other !== item && Math.hypot(other.x - item.x, other.y - item.y) < CROWDED);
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
