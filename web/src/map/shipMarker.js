import L from 'leaflet';
import { COLOURS } from './colours.js';
import { LABEL_LEFT, labelWidth } from './labels.js';

const LABEL_FONT = '600 12px "IBM Plex Sans", system-ui, sans-serif';
const FAINT = 0.22; // How much is left of a vessel of another kind than the tile that is pressed.
const SELECTION_GAP = 6; // Between the open vessel and the white ring around it.

// One vessel on the canvas: an arrow, a diamond if it moves but did not say where to, a dot if it does
// not move, or a hollow ring when out of date.
// Leaflet's circle marker does the positioning and the clicking; only the drawing is different.
export const ShipMarker = L.CircleMarker.extend({
  options: { radius: 7, weight: 2, mark: undefined, direction: null, label: '', selected: false, faint: false },

  // Leaflet redraws only this rectangle, so it has to include the label. Twice the usual width
  // leaves room for wide letters.
  _updateBounds() {
    L.CircleMarker.prototype._updateBounds.call(this);
    const { min, max } = this._pxBounds;
    this._pxBounds = L.bounds(min.subtract([8, 8]), max.add([LABEL_LEFT + 2 * labelWidth(this.options.label), 8]));
  },

  _updatePath() {
    if (!this._renderer._drawing || this._empty()) return;
    const ctx = this._renderer._ctx;
    const { mark, direction, label, selected, faint } = this.options;
    ctx.save();
    ctx.translate(this._point.x, this._point.y);
    if (faint) ctx.globalAlpha = FAINT;
    if (selected) drawSelection(ctx, this._radius);
    if (mark === 'outOfDate') drawRing(ctx, this._radius);
    else if (mark === 'still') drawDot(ctx, this._radius - 1.5);
    else if (direction === null) drawDiamond(ctx, this._radius);
    else drawArrow(ctx, this._radius, direction);
    const left = selected ? this._radius + SELECTION_GAP + 6 : LABEL_LEFT;
    if (label) drawLabel(ctx, { text: label, left, colour: mark === 'outOfDate' ? COLOURS.outOfDate : COLOURS.ink });
    ctx.restore();
  },
});

function drawSelection(ctx, radius) {
  ctx.beginPath();
  ctx.arc(0, 0, radius + SELECTION_GAP, 0, 2 * Math.PI);
  ctx.strokeStyle = COLOURS.selected;
  ctx.lineWidth = 3;
  ctx.stroke();
}

// Dark inside, so the ring stays visible on top of other vessels and any background.
function drawRing(ctx, radius) {
  ctx.beginPath();
  ctx.arc(0, 0, radius - 1.5, 0, 2 * Math.PI);
  ctx.fillStyle = COLOURS.edge;
  ctx.fill();
  ctx.strokeStyle = COLOURS.edge;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = COLOURS.outOfDate;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function fillWithEdge(ctx, colour) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLOURS.edge;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.fill();
}

function drawDot(ctx, radius) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  fillWithEdge(ctx, COLOURS.still);
}

function drawDiamond(ctx, radius) {
  ctx.beginPath();
  ctx.moveTo(0, -radius);
  ctx.lineTo(radius, 0);
  ctx.lineTo(0, radius);
  ctx.lineTo(-radius, 0);
  ctx.closePath();
  fillWithEdge(ctx, COLOURS.moving);
}

function drawArrow(ctx, radius, degrees) {
  ctx.save();
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.beginPath();
  ctx.moveTo(0, -radius - 4);
  ctx.lineTo(radius, radius);
  ctx.lineTo(0, radius - 4);
  ctx.lineTo(-radius, radius);
  ctx.closePath();
  fillWithEdge(ctx, COLOURS.moving);
  ctx.restore();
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
