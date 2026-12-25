import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { fakeCanvas } from './helpers.js';

// Leaflet needs a browser. This one has no real canvas, so what would be drawn is written down. Each
// sign is a small picture of its own. It is written down as the colour and the first corner of its
// pieces, and `places` says where its middle was put and how wide it was.
const { window } = new JSDOM('<div id="map"></div>', { pretendToBeVisual: true });
let drawn = [];
let places = [];
const written = (colour, [x, y]) => `${colour} from ${x.toFixed(1)},${y.toFixed(1)}`;
window.HTMLCanvasElement.prototype.getContext = function getContext() {
  const painted = [];
  let start;
  let origin;
  this.painted ??= painted;
  this.context ??= fakeCanvas({
    beginPath: () => { start = null; },
    moveTo: (...corner) => { start ??= corner; },
    fill() { painted.push(written(this.fillStyle, start)); },
    translate: (...point) => { origin = point; },
    drawImage: (picture, left, top, width, height) => {
      drawn.push(picture.painted.join(' '));
      places.push({ middle: [origin[0] + left + width / 2, origin[1] + top + height / 2], width });
    },
    fillText: (text) => drawn.push(`text ${text}`),
  });
  return this.context;
};
window.WebKitCSSMatrix = class { m11 = 1; }; // Leaflet animates only in a browser that has this.
Object.assign(globalThis, { window, document: window.document });
const { default: L } = await import('leaflet');
const { createVesselLayer } = await import('../src/map/vesselLayer.js');
const { piecesOf } = await import('../src/map/shapes.js');
const signOf = (mark, direction = null) => piecesOf(mark, direction).map(({ colour, lines: [[corner]] }) => written(colour, corner)).join(' ');

const at = (clock) => `2023-01-01T${clock}Z`;
const vessel = (more = {}) => ({ mmsi: '1', name: 'SHIP', latitude: 29.5, longitude: -95, speed: 0, course: null, heading: null,
  reportedAt: at('00:40:00'), ageSeconds: 0, status: 'current', trail: [], ...more });
const nextFrame = () => new Promise((resolve) => { window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)); });
let map;
let layer;

function openMap(options) {
  map?.remove();
  const box = window.document.getElementById('map');
  Object.defineProperties(box, { clientWidth: { value: 800, configurable: true }, clientHeight: { value: 600, configurable: true } });
  map = L.map(box, { fadeAnimation: false, zoomAnimation: false, ...options }).setView([29.5, -95], 13);
  layer = createVesselLayer(map, () => {});
}
beforeEach(async () => {
  await nextFrame(); // Lets the last test finish its drawing.
  openMap();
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

test('moving, not moving and out of date each have their own sign, and an old position shows its age', async () => {
  const signs = async (more) => {
    drawn = [];
    show(vessel(more));
    await nextFrame();
    return [...new Set(drawn)];
  };
  assert.deepEqual(await signs({ speed: 8, course: 90 }), [signOf('moving', 90)]);
  assert.deepEqual(await signs({ speed: 8, heading: 90 }), [signOf('moving')], 'it did not say where it is going');
  assert.deepEqual(await signs({ speed: 8, course: 42 }), [signOf('moving', 42)], 'every direction, not only the four main ones');
  assert.deepEqual(await signs({ heading: 90 }), [signOf('still', 90)]);
  assert.deepEqual(await signs({ course: 90 }), [signOf('still')], 'it did not say where its bow points');
  assert.deepEqual(await signs({ status: 'outOfDate', ageSeconds: 19 * 60, speed: 8, course: 90 }), [signOf('outOfDate'), 'text 19 min old']);
});

test('the signs grow on a close map, and their middle is always where the last report was', async () => {
  const position = [29.51, -95.02];
  show(vessel({ latitude: position[0], longitude: position[1] }));
  const widths = [];
  for (const zoom of [9, 11, 13, 14]) {
    map.setZoom(zoom);
    await nextFrame();
    const { middle, width } = places.at(-1);
    const { x, y } = map.latLngToLayerPoint(position);
    assert.deepEqual(middle, [x, y]);
    widths.push(width);
  }
  assert.deepEqual(widths, [42, 48, 68, 78]);
});

test('what arrives during a zoom waits until Leaflet has finished the animation', async () => {
  openMap({ zoomAnimation: true });
  const { marker } = show(vessel());
  await nextFrame();
  map.setZoom(14);
  await nextFrame();
  assert.equal(map.getZoom(), 14, 'Leaflet already counts with the new zoom');

  drawn = [];
  show(vessel({ latitude: 29.51, speed: 8 }), vessel({ mmsi: '2' }));
  await nextFrame();
  assert.deepEqual(drawn, [], 'the picture that is being stretched stays as it is');

  await new Promise((resolve) => { map.once('zoomend', resolve); });
  await nextFrame();
  assert.deepEqual(new Set(drawn), new Set([signOf('moving'), signOf('still')]));
  assert.equal(marker.getLatLng().lat, 29.51);
});

test('the part of the map that is drawn again holds the whole sign and its label', () => {
  const roomAround = (more, zoom) => {
    map.setZoom(zoom);
    const { marker } = show(vessel(more));
    const middle = map.latLngToLayerPoint(marker.getLatLng());
    const { min, max } = marker._pxBounds;
    return { left: middle.x - min.x, above: middle.y - min.y, right: max.x - middle.x, below: max.y - middle.y };
  };
  for (const [zoom, size] of [[11, 1], [15, 1.8]]) {
    const reach = Math.floor(24 * size); // As far as the wake goes, in any direction.
    const ship = roomAround({ speed: 8, course: 90 }, zoom);
    assert.ok(Object.values(ship).every((room) => room >= reach), JSON.stringify({ zoom, ship }));
    const label = roomAround({ status: 'outOfDate', ageSeconds: 19 * 60 }, zoom);
    assert.ok(label.right >= 12 * size + 12 * '19 min old'.length, 'no letter is wider than 12 pixels');
  }
});

test('a vessel that is out of date is drawn on top of the others', async () => {
  drawn = [];
  const old = vessel({ mmsi: '2', status: 'outOfDate', ageSeconds: 900 });
  show(old, vessel({ mmsi: '1' }), vessel({ mmsi: '3', speed: 8 }));
  await nextFrame();
  assert.deepEqual(new Set(drawn), new Set([signOf('moving'), signOf('still'), signOf('outOfDate')]));
  assert.equal(drawn.at(-1), signOf('outOfDate'));
});

test('a ring stays on top when a vessel goes out of date, and after another one was selected', async () => {
  const ringOnTop = () => drawn.lastIndexOf(signOf('outOfDate')) > drawn.lastIndexOf(signOf('still'));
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

test('a press counts from the bow to the stern, but not beside the ship', () => {
  const press = (more, ...points) => {
    const { marker } = show(vessel(more));
    const middle = map.latLngToLayerPoint(marker.getLatLng());
    return points.map((point) => marker._containsPoint(middle.add(point)));
  };
  const [right, left, above, below] = [[22, -5], [-20, -5], [0, -22], [0, 14]];
  assert.deepEqual(press({ speed: 8, course: 90 }, right, left, above, below), [true, true, false, false]);
  assert.deepEqual(press({ speed: 8, course: 0 }, right, left, above, below), [false, false, true, true]);
  assert.deepEqual(press({ status: 'outOfDate', ageSeconds: 900 }, [0, 0], [9, 0], right, left), [true, true, false, false]);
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
