import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { fakeCanvas, startVite } from './helpers.js';

// The whole website in a browser made of code, and a server that sends only what a test tells it to.
const { window } = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
const { document } = window;

class Socket {
  constructor() {
    server = this;
    this.sent = [];
  }
  send(text) { this.sent.push(JSON.parse(text)); }
  close() { this.onclose?.(); }
}
let server;

const at = (clock) => `2023-01-01T${clock}Z`;
const range = { from: at('00:00:00'), to: at('00:59:59') };
const answers = {
  '/summary': { rows: 3, marked: 0, vessels: 3, range, activity: [] },
  '/faults': { scores: [], counts: {}, faults: [], limits: [] },
};

window.HTMLCanvasElement.prototype.getContext = () => fakeCanvas();
window.matchMedia = () => ({ matches: false });
let mapSize;
Object.defineProperties(window.HTMLElement.prototype, {
  clientWidth: { get: () => mapSize.width },
  clientHeight: { get: () => mapSize.height },
});
Object.assign(globalThis, {
  window,
  document,
  WebSocket: Socket,
  ResizeObserver: class { observe() {} disconnect() {} },
  fetch: async (address) => Response.json(answers[address.split('?')[0]]),
  IS_REACT_ACT_ENVIRONMENT: true,
});

let vite;
let App;
let createRoot;
let root;
let map;
before(async () => {
  const { default: L } = await import('leaflet');
  L.Map.addInitHook(function remember() { map = this; });
  ({ createRoot } = await import('react-dom/client'));
  vite = await startVite();
  ({ default: App } = await vite.ssrLoadModule('/src/App.jsx'));
});

afterEach(closePage);
after(() => vite.close());

async function openPage(address, { width = 800, height = 600 } = {}) {
  mapSize = { width, height };
  window.history.replaceState(null, '', address);
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(createElement(App)));
}

// Leaflet draws in the next frame of the browser. That has to be over before the page goes away.
async function closePage() {
  await new Promise((done) => { window.requestAnimationFrame(done); });
  await act(async () => root.unmount());
}

const vessel = (mmsi, name, speed) => ({ mmsi, name, speed, vesselType: 31, latitude: 29.5, longitude: -95, course: 90,
  heading: null, reportedAt: at('00:39:30'), ageSeconds: 30, status: 'current', trail: [] });
const ANNA = vessel('1', 'ANNA', 8);
const BERTA = vessel('2', 'BERTA', 0);

// The server says what is known at one time. CARLA has not been heard yet, unless a test sends her.
async function sendPicture({ vessels = [ANNA, BERTA], notShown = [{ mmsi: '3', name: 'CARLA', reason: 'notHeardYet' }], ...more } = {}) {
  const picture = { type: 'picture', jump: 0, at: at('00:40:00'), playing: false, rate: 1, range, imports: 1, vessels, notShown, ...more };
  await act(async () => server.onmessage({ data: JSON.stringify(picture) }));
}

const textOf = (selector) => document.querySelector(selector)?.textContent ?? '(not there)';
async function press(text) {
  const button = [...document.querySelectorAll('button')].find((found) => found.textContent.trim().startsWith(text));
  assert.ok(button, `there is no button "${text}"`);
  await act(async () => { button.focus(); button.click(); });
}
const pressOnMap = ({ mmsi }) => act(async () => map.eachLayer((layer) => layer.mmsi === mmsi && layer.fire('click', {}, true)));

test('without the server the page says so, and claims nothing about the data', async () => {
  await openPage(`/?vessel=1&at=${at('00:40:00')}`);
  await act(async () => server.close());
  assert.match(textOf('.notices'), /The server cannot be reached/);
  assert.equal(textOf('.tile-value'), '–');
  assert.equal(textOf('.details'), '(not there)');
});

test('a pressed tile shows its vessels in the list, also while a vessel is open', async () => {
  await openPage(`/?at=${at('00:40:00')}`);
  await sendPicture();
  await press('BERTA');
  assert.match(textOf('.details'), /BERTA/);
  await press('Moving');
  assert.equal(textOf('.details'), '(not there)');
  assert.match(textOf('.vessels header'), /^1 of 3 vessels/);
  assert.match(textOf('.rows'), /^ANNA/);
});

test('the way back ends on the row of the vessel, or on the title when that row is hidden', async () => {
  await openPage(`/?at=${at('00:40:00')}`);
  await sendPicture();
  await press('BERTA');
  await press('Back to the list');
  assert.match(document.activeElement.textContent, /^BERTA/);

  await press('Moving');
  await pressOnMap(BERTA);
  assert.match(textOf('.details'), /BERTA/);
  await press('Back to the list');
  assert.equal(document.activeElement.textContent, '1 of 3 vessels');
});

test('the map goes to a chosen vessel once it has a position, but only while it is open', async () => {
  const carla = { ...vessel('3', 'CARLA', 0), latitude: 29.9 };
  const isInTheMiddle = () => Math.abs(map.getCenter().lat - carla.latitude) < 0.01;
  await openPage(`/?at=${at('00:40:00')}`);
  await sendPicture();
  await press('CARLA');
  await press('Back to the list');
  await sendPicture({ vessels: [ANNA, BERTA, carla], notShown: [] });
  assert.equal(isInTheMiddle(), false);

  await press('CARLA');
  assert.equal(isInTheMiddle(), true);
});

test('the map moves only when the reader asks for it', async () => {
  const elsewhere = [29, -94];
  const isElsewhere = () => map.getCenter().equals(elsewhere, 0.001);
  await openPage(`/?at=${at('00:40:00')}`);
  await sendPicture();
  map.setView(elsewhere);
  await sendPicture(); // New reports do not bring the map back,
  assert.ok(isElsewhere());
  await pressOnMap(BERTA); // a vessel that is pressed on the map is in sight already,
  assert.ok(isElsewhere());
  await press('Back to the list');
  await press('ANNA'); // and a vessel from the list comes into the middle once.
  assert.ok(!isElsewhere());
  map.setView(elsewhere);
  await sendPicture();
  assert.ok(isElsewhere());
});

test('at the start every vessel is in sight, and on a phone none is behind the buttons or the scale', async () => {
  // So far apart that they need nearly all the height that a phone has between the two.
  const north = { ...ANNA, latitude: 29.78 };
  const south = { ...BERTA, latitude: 29.2 };
  for (const { width, height, above, below } of [
    { width: 360, height: 600, above: 46, below: 62 },
    { width: 360, height: 100, above: 0, below: 0 },
  ]) {
    await openPage(`/?at=${at('00:40:00')}`, { width, height });
    await sendPicture({ vessels: [north, south] });
    const [top, bottom] = [north, south].map(({ latitude, longitude }) => map.latLngToContainerPoint([latitude, longitude]).y);
    assert.ok(top >= above && top < bottom && bottom <= height - below, `${width} x ${height}: from ${top} to ${bottom}`);
    await closePage();
  }
});

test('a message about a time goes away when it has done its work', async () => {
  const input = () => document.querySelector('.jump input');
  const type = (text) => act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input(), text);
    input().dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await openPage('/?at=banana');
  await sendPicture();
  assert.match(textOf('.notices'), /time in this link could not be read/);

  await type('9:99');
  await press('Go');
  assert.equal(textOf('.field-error'), 'Type a time such as 00:40.');
  await press('10x'); // The reader does something else.
  assert.equal(textOf('.field-error'), '(not there)');

  await press('Go');
  assert.equal(textOf('.field-error'), 'Type a time such as 00:40.');
  await type('0:20');
  assert.equal(textOf('.field-error'), '(not there)');
  await press('Go'); // The first jump.
  assert.equal(textOf('.notices'), '');
});

// What the server says about a file with one hour of New York.
const covers = { from: at('01:00:05'), to: at('01:59:50'), south: 40.4, west: -74.3, north: 40.9, east: -73.6 };
async function loadFile(answer) {
  answers['/imports'] = { added: 3, repeated: 0, marked: 0, covers, ...answer };
  const input = document.querySelector('dialog input[type=file]');
  Object.defineProperty(input, 'files', { value: [new File(['a row'], 'newyork.csv')], configurable: true });
  await act(async () => { input.dispatchEvent(new window.Event('change', { bubbles: true })); });
  await act(async () => {
    document.querySelector('dialog form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((done) => { setTimeout(done, 20); });
  });
}

test('after a file is loaded, the map goes to its vessels and their time by itself, once', async () => {
  const jumps = () => server.sent.filter(({ type }) => type === 'jump');
  const isInSight = ({ latitude, longitude }) => map.getBounds().contains([latitude, longitude]);
  const newYork = { ...vessel('4', 'DORA', 8), latitude: 40.6, longitude: -74, reportedAt: at('01:09:50') };
  await openPage(`/?at=${at('00:40:00')}`);
  await sendPicture();
  await press('Out of date');
  await pressOnMap(BERTA);

  await loadFile();
  assert.match(textOf('dialog [role=status]'), /^Loaded\..*The map now shows this file, at 01:10:05 UTC on 1 January 2023\.$/);
  assert.deepEqual(jumps(), [], 'the replay has not heard of the new data yet, and would stop at 00:59:59');

  const longer = { imports: 2, range: { from: range.from, to: at('01:59:50') } };
  await sendPicture(longer);
  assert.deepEqual(jumps(), [{ type: 'jump', at: at('01:10:05'), jump: 1 }]);
  await sendPicture({ ...longer, jump: 1, at: at('01:10:05'), vessels: [ANNA, BERTA, newYork] });
  assert.ok(isInSight(newYork) && !isInSight(ANNA));
  assert.equal(textOf('.details'), '(not there)');
  assert.equal(textOf('.vessels h2'), 'All 4 vessels', 'no tile hides the new vessels');

  // The reader looks elsewhere, and later data does not bring the map back.
  map.setView([29, -94]);
  await press('Out of date');
  await sendPicture({ ...longer, jump: 1, at: at('01:10:05'), vessels: [ANNA, BERTA, newYork] });
  assert.ok(!isInSight(newYork));
  assert.match(textOf('.vessels h2'), /^\d of 4 vessels$/);
  assert.equal(jumps().length, 1);

  await loadFile({ added: 0 }); // The same file again goes there again.
  assert.match(textOf('dialog [role=status]'), /^Nothing new in this file\./);
  assert.ok(isInSight(newYork));
});

test('a file without a used row leaves the map where it is', async () => {
  await openPage(`/?at=${at('00:40:00')}`);
  await sendPicture();
  const before = map.getCenter();
  await loadFile({ covers: null });
  assert.doesNotMatch(textOf('dialog [role=status]'), /map/);
  assert.ok(map.getCenter().equals(before) && server.sent.length === 0);
});

test('the fault report has no map, so a loaded file gets a link that opens the map at the right place and time', async () => {
  await openPage('/fault-report');
  await loadFile();
  const link = document.querySelector('dialog [role=status] a');
  assert.equal(link.textContent, 'Show this file on the map');
  await closePage();

  await openPage(link.getAttribute('href'));
  await sendPicture({ at: at('01:10:05') });
  assert.ok(map.getBounds().contains([[covers.south, covers.west], [covers.north, covers.east]]));
  assert.ok(!map.getBounds().contains([ANNA.latitude, ANNA.longitude]));
});
