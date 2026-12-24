import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { JSDOM } from 'jsdom';

// Leaflet needs a browser. This one has no real canvas, so what would be drawn is written down.
const { window } = new JSDOM('<div id="map"></div>', { pretendToBeVisual: true });
let drawn = [];
const canvas = {
  arc: () => drawn.push('circle'),
  lineTo: () => drawn.push('line'),
  fillText: (text) => drawn.push(`text ${text}`),
  stroke() { drawn.push(`stroke ${this.strokeStyle}`); },
  fill() { drawn.push(`fill ${this.fillStyle}`); },
};
const context = new Proxy(canvas, { get: (target, key) => target[key] ?? (() => {}) });
window.HTMLCanvasElement.prototype.getContext = () => context;
Object.assign(globalThis, { window, document: window.document });
const { default: L } = await import('leaflet');
const { createVesselLayer } = await import('../src/map/vesselLayer.js');
const { COLOURS } = await import('../src/map/shipMarker.js');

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
  layer.update(new Map(vessels.map((entry) => [entry.mmsi, entry])), null);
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

test('an out-of-date vessel is a grey ring with its age, and never looks like a current one', async () => {
  drawn = [];
  show(vessel({ status: 'outOfDate', ageSeconds: 19 * 60 }));
  await nextFrame();
  assert.ok(drawn.includes(`stroke ${COLOURS.outOfDate}`) && drawn.includes('text 19 min old'), drawn.join());
  assert.ok(!drawn.includes(`fill ${COLOURS.current}`));

  drawn = [];
  show(vessel());
  await nextFrame();
  assert.ok(drawn.includes(`fill ${COLOURS.current}`), drawn.join());
  assert.ok(!drawn.includes(`stroke ${COLOURS.outOfDate}`));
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
  assert.equal(tooltip.querySelector('img'), null);
  assert.equal(tooltip.querySelector('strong').textContent, '<img src=x onerror=alert(1)>');
});
