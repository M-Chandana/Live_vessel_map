import L from 'leaflet';
import { LABEL_LEFT, labelWidth } from './labels.js';

const LABEL_FONT = '600 12px system-ui, "Segoe UI", sans-serif';

export const COLOURS = { current: '#0b57d0', outOfDate: '#4b5563', edge: '#ffffff', selected: '#d9480f' };

// One vessel on the canvas: an arrow, a dot, or a hollow ring when out of date.
// Leaflet's circle marker does the positioning and the clicking; only the drawing is different.
export const ShipMarker = L.CircleMarker.extend({
  options: { radius: 7, weight: 2, outOfDate: false, direction: null, label: '', selected: false },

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
    const { outOfDate, direction, label, selected } = this.options;
    ctx.save();
    ctx.translate(this._point.x, this._point.y);
    if (selected) drawSelection(ctx, this._radius);
    if (outOfDate) drawRing(ctx, this._radius);
    else if (direction === null) drawDot(ctx, this._radius - 1.5);
    else drawArrow(ctx, this._radius, direction);
    if (label) drawLabel(ctx, label);
    ctx.restore();
  },
});

function drawSelection(ctx, radius) {
  ctx.beginPath();
  ctx.arc(0, 0, radius + 6, 0, 2 * Math.PI);
  ctx.strokeStyle = COLOURS.selected;
  ctx.lineWidth = 3;
  ctx.stroke();
}

// White inside, so the ring stays visible on top of other vessels and any background.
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

function fillWithEdge(ctx) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLOURS.edge;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = COLOURS.current;
  ctx.fill();
}

function drawDot(ctx, radius) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  fillWithEdge(ctx);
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
  fillWithEdge(ctx);
  ctx.restore();
}

function drawLabel(ctx, text) {
  ctx.font = LABEL_FONT;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLOURS.edge;
  ctx.lineWidth = 4;
  ctx.strokeText(text, LABEL_LEFT, 0);
  ctx.fillStyle = '#1f2937';
  ctx.fillText(text, LABEL_LEFT, 0);
}
