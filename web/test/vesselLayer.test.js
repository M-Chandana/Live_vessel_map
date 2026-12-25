import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { fakeCanvas } from './helpers.js';

// Leaflet needs a browser. This one has no real canvas, so what would be drawn is written down.
const { window } = new JSDOM('<div id="map"></div>', { pretendToBeVisual: true });
let drawn = [];
const canvas = fakeCanvas({
  arc: () => drawn.push('circle'),
  lineTo: () => drawn.push('line'),
  rotate: () => drawn.push('turned'),
  fillText: (text) => drawn.push(`text ${text}`),
  stroke() { drawn.push(`stroke ${this.strokeStyle}`); },
  fill() { drawn.push(`fill ${this.fillStyle}`); },
});
window.HTMLCanvasElement.prototype.getContext = () => canvas;
Object.assign(globalThis, { window, document: window.document });
const { default: L } = await import('leaflet');
const { createVesselLayer } = await import('../src/map/vesselLayer.js');
const { COLOURS } = await import('../src/map/colours.js');

const at = (clock) => `2023-01-01T${clock}Z`;
const vessel = (more = {}) => ({ mmsi: '1', name: 'SHIP', latitude: 29.5, longitude: -95, speed: 0, course: null, heading: null,
  reportedAt: at('00:40:00'), ageSeconds: 0, status: 'current', trail: [], ...more });
const nextFrame = () => new Promise((resolve) => { window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)); });
let map;
let layer;

beforeEach(() => {
  map?.remove();
  const box = window.document.getElementById('map');
  Object.defineProperties(box, { clientWidth: { value: 800, configurable: true }, clientHeight: { value: 600, configurable: true } });
  map = L.map(box, { fadeAnimation: false, zoomAnimation: false }).setView([29.5, -95], 13);
  layer = createVesselLayer(map, () => {});
});

function show(...vessels) {
  return showWith({}, ...vessels);
}

// `chosen` is what the reader chose: { selected } for an open vessel, { kind } for a pressed tile.
function showWith(chosen, ...vessels) {
  layer.update(new Map(vessels.map((entry) => [entry.mmsi, entry])), { selected: null, kind: 'all', ...chosen });
  const layers = [];
  map.eachLayer((entry) => layers.push(entry));
  return { trail: layers.find((entry) => entry instanceof L.Polyline), marker: layers.find((entry) => entry instanceof L.CircleMarker) };
}

test('no line is drawn across a silence', () => {
  const { trail } = show(vessel({ trail: [
    [29.50, -95, at('00:30:00')], [29.51, -95, at('00:31:00')], [29.60, -95, at('00:38:00')], [29.61, -95, at('00:39:00')],
  ] }));
  assert.deepEqual(trail.getLatLngs().map((line) => line.map(({ lat }) => lat)), [[29.5, 29.51], [29.6, 29.61]]);
});

test('moving, not moving and out of date each have their own colour, and an old position shows its age', async () => {
  drawn = [];
  show(vessel({ status: 'outOfDate', ageSeconds: 19 * 60, speed: 8, course: 90 }));
  await nextFrame();
  assert.ok(drawn.includes(`stroke ${COLOURS.outOfDate}`) && drawn.includes('text 19 min old'), drawn.join());
  assert.ok(!drawn.includes(`fill ${COLOURS.moving}`) && !drawn.includes(`fill ${COLOURS.still}`));

  drawn = [];
  show(vessel());
  await nextFrame();
  assert.ok(drawn.includes(`fill ${COLOURS.still}`) && !drawn.includes(`fill ${COLOURS.moving}`), drawn.join());
  assert.ok(!drawn.includes(`stroke ${COLOURS.outOfDate}`));

  drawn = [];
  show(vessel({ speed: 8, course: 90 }));
  await nextFrame();
  assert.ok(drawn.includes(`fill ${COLOURS.moving}`) && !drawn.includes(`fill ${COLOURS.still}`), drawn.join());
});

test('a vessel that moves without giving a direction is not drawn as an arrow', async () => {
  drawn = [];
  show(vessel({ speed: 8, course: 90 }));
  await nextFrame();
  assert.ok(drawn.includes('turned'), drawn.join());

  drawn = [];
  show(vessel({ speed: 8 }));
  await nextFrame();
  assert.ok(drawn.includes(`fill ${COLOURS.moving}`) && !drawn.includes('turned'), drawn.join());
});

test('a vessel that is out of date is drawn on top of the others', async () => {
  drawn = [];
  const old = vessel({ mmsi: '2', status: 'outOfDate', ageSeconds: 900 });
  show(old, vessel({ mmsi: '1' }), vessel({ mmsi: '3', speed: 8 }));
  await nextFrame();
  const last = (what) => drawn.findLastIndex((entry) => entry === what);
  assert.ok(last(`stroke ${COLOURS.outOfDate}`) > last(`fill ${COLOURS.still}`) && last(`stroke ${COLOURS.outOfDate}`) > last(`fill ${COLOURS.moving}`), drawn.join());
});

test('a ring stays on top when a vessel goes out of date, and after another one was selected', async () => {
  const ringOnTop = () => drawn.findLastIndex((entry) => entry === `stroke ${COLOURS.outOfDate}`) > drawn.findLastIndex((entry) => entry === `fill ${COLOURS.still}`);
  const other = vessel({ mmsi: '2' });
  const old = vessel({ mmsi: '1', status: 'outOfDate', ageSeconds: 301 });
  show(other, vessel({ mmsi: '1' })); // The last one added starts at the bottom.
  await nextFrame();

  drawn = [];
  show(old, other);
  await nextFrame();
  assert.ok(ringOnTop(), drawn.join());

  drawn = [];
  showWith({ selected: '2' }, old, other);
  await nextFrame();
  assert.ok(!ringOnTop(), 'the selected vessel is on top');

  drawn = [];
  show(old, other);
  await nextFrame();
  assert.ok(ringOnTop(), drawn.join());
});

test('a pressed tile makes the other kinds faint, but never removes them or the open vessel', () => {
  const faintOnes = (chosen) => {
    showWith(chosen, vessel({ mmsi: '1' }), vessel({ mmsi: '2', speed: 8 }), vessel({ mmsi: '3', status: 'outOfDate', ageSeconds: 900 }));
    const faint = [];
    map.eachLayer((entry) => { if (entry.options.faint) faint.push(entry.mmsi); });
    return faint.sort();
  };
  assert.deepEqual(faintOnes({ kind: 'all' }), []);
  assert.deepEqual(faintOnes({ kind: 'moving' }), ['1', '3']);
  assert.deepEqual(faintOnes({ kind: 'moving', selected: '3' }), ['1']);
  assert.deepEqual(faintOnes({ kind: 'notShown' }), ['1', '2', '3']);
  assert.deepEqual(faintOnes({ kind: 'all' }), [], 'and back again');
});

test('a vessel stays exactly where it last reported', () => {
  const { marker } = show(vessel());
  show(vessel({ status: 'outOfDate', ageSeconds: 900 }));
  assert.deepEqual([marker.getLatLng().lat, marker.getLatLng().lng], [29.5, -95]);
});

test('a name with HTML in it is shown as text', () => {
  const { marker } = show(vessel({ name: '<img src=x onerror=alert(1)>' }));
  marker.fire('mouseover', { latlng: marker.getLatLng() }, true);
  const tooltip = window.document.querySelector('.leaflet-tooltip');
  assert.match(tooltip.textContent, /MMSI 1Last report at 00:40:00 UTC, under 1 min ago/);
  assert.equal(tooltip.querySelector('img'), null);
  assert.equal(tooltip.querySelector('strong').textContent, '<img src=x onerror=alert(1)>');
});
