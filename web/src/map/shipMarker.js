import L from 'leaflet';
import { COLOURS } from './colours.js';
import { labelLeft, labelWidth } from './labels.js';
import { piecesOf, REACH } from './shapes.js';

const LABEL_FONT = '600 12px "IBM Plex Sans", system-ui, sans-serif';
const FAINT = 0.22; // How much is left of a vessel of another kind than the tile that is pressed.
const SELECTION_RADIUS = 18; // The white ring around the open vessel.

// One vessel on the canvas, with the 3D models of shapes.js. `size` makes it larger on a close map.
// Leaflet's circle marker does the positioning and the clicking; only the drawing is different.
export const ShipMarker = L.CircleMarker.extend({
  options: { weight: 2, mark: undefined, direction: null, size: 1, label: '', selected: false, faint: false },

  setLook(look) {
    Object.assign(this.options, look);
    this._picture = pictureOf(look);
  },

  // Leaflet redraws only this rectangle, so it has to include the wake and the label. Twice the usual
  // width leaves room for wide letters.
  _updateBounds() {
    const { size, label, selected } = this.options;
    const reach = REACH * size;
    const right = Math.max(reach, labelLeft(size, selected) + 2 * labelWidth(label));
    this._pxBounds = L.bounds(this._point.subtract([reach, reach]), this._point.add([right, reach]));
  },

  // A press counts along the whole ship and a little beside it. A sign without a direction is round.
  _containsPoint(point) {
    const { direction, size } = this.options;
    const [halfLength, halfWidth] = direction === null ? [0, 7] : [10, 5];
    const angle = ((direction ?? 0) * Math.PI) / 180;
    const bow = L.point(Math.sin(angle), -Math.cos(angle)).multiplyBy(halfLength * size);
    const middle = this._point.subtract([0, 3 * size]); // The deck is above the water.
    const distance = L.LineUtil.pointToSegmentDistance(point, middle.add(bow), middle.subtract(bow));
    return distance <= halfWidth * size + this._clickTolerance();
  },

  _updatePath() {
    if (!this._renderer._drawing || this._empty()) return;
    const ctx = this._renderer._ctx;
    const { mark, size, label, selected, faint } = this.options;
    const { canvas, half } = this._picture;
    ctx.save();
    ctx.translate(this._point.x, this._point.y);
    if (faint) ctx.globalAlpha = FAINT;
    if (selected) drawSelection(ctx, SELECTION_RADIUS * size);
    ctx.drawImage(canvas, -half, -half, 2 * half, 2 * half);
    const colour = mark === 'outOfDate' ? COLOURS.outOfDate : COLOURS.ink;
    if (label) drawLabel(ctx, { text: label, left: labelLeft(size, selected), colour });
    ctx.restore();
  },
});

// Vessels that look the same share one small picture. It is painted once and then only copied, which
// keeps a map with thousands of them quick.
const SHARPNESS = L.Browser.retina ? 2 : 1; // The same as Leaflet's own canvas.
const DIRECTION_STEP = 3; // Degrees. The bow is then less than half a pixel beside its real place.
let pictures = { size: null, byLook: new Map() }; // Of one size, because the whole map has the same.

function pictureOf({ mark, direction, size }) {
  if (pictures.size !== size) pictures = { size, byLook: new Map() };
  const turned = direction === null ? null : Math.round(direction / DIRECTION_STEP) * DIRECTION_STEP;
  const look = `${mark} ${turned}`;
  if (!pictures.byLook.has(look)) pictures.byLook.set(look, paint(piecesOf(mark, turned), size));
  return pictures.byLook.get(look);
}

// `half` is half the width of the picture on the map. The sign is in the middle.
function paint(pieces, size) {
  const canvas = document.createElement('canvas');
  const half = Math.ceil(REACH * size);
  canvas.width = canvas.height = 2 * half * SHARPNESS;
  const ctx = canvas.getContext('2d');
  ctx.scale(SHARPNESS, SHARPNESS);
  ctx.translate(half, half);
  ctx.scale(size, size);
  ctx.lineJoin = 'round';
  for (const { lines, colour, width } of pieces) {
    ctx.beginPath();
    for (const [[startX, startY], ...others] of lines) {
      ctx.moveTo(startX, startY);
      for (const [x, y] of others) ctx.lineTo(x, y);
      ctx.closePath();
    }
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  return { canvas, half };
}

function drawSelection(ctx, radius) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  ctx.strokeStyle = COLOURS.selected;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawLabel(ctx, { text, left, colour }) {
  ctx.font = LABEL_FONT;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLOURS.edge;
  ctx.lineWidth = 4;
  ctx.strokeText(text, left, 0);
  ctx.fillStyle = colour;
  ctx.fillText(text, left, 0);
}
