import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { startVite } from './helpers.js';

let vite;
before(async () => { vite = await startVite(); });
after(() => vite.close());

async function draw(file, props) {
  const { default: part } = await vite.ssrLoadModule(file);
  return renderToStaticMarkup(createElement(part, props));
}

// The words on the page before anything is pressed, so without the explanations.
const wordsOf = (html) => textOf(html.replace(/<div[^>]*class="explanation">.*?<\/div>/g, ' '));
const textOf = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const rows = { loaded: 22316, used: 21824, marked: 492, repeated: 438, wrongClock: 54, unreadable: 0 };
const score = (numbers) => [{ type: 'silentVessel', planted: null, caught: null, missed: null, markedByMistake: null, ...numbers }];

test('each tile has its own number, its meaning and an explanation', async () => {
  const fleet = { all: 672, onMap: 664, moving: 90, still: 500, outOfDate: 74, notShown: 8, withoutSpeed: 0, oldestSeconds: 1920, notHeardYet: 7, wrongClock: 1 };
  const html = await draw('/src/map/FleetTiles.jsx', { fleet, kind: 'outOfDate', onKind() {} });
  assert.equal(wordsOf(html), [
    'All vessels 672 664 on the map, 8 not shown', 'Moving 90 0.5 knots or faster', 'Not moving 500 under 0.5 knots',
    'Out of date 74 no report for 5 min', 'Not shown 8 no position to show',
  ].join(' '));
  assert.equal(html.match(/popover="auto"/g).length, 5);
  assert.deepEqual(html.match(/aria-pressed="\w+"/g).map((found) => found.includes('true')), [false, false, false, true, false]);
});

test('no part of a small sign is cut off', async () => {
  for (const type of ['moving', 'still', 'outOfDate']) {
    const svg = decodeURIComponent(/src="data:image\/svg\+xml,([^"]+)"/.exec(await draw('/src/components/Mark.jsx', { type }))[1]);
    const [left, top, width, height] = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
    for (const [, path, thickness] of svg.matchAll(/ d="([^"]+)"[^>]* stroke-width="([^"]+)"/g)) {
      for (const [, x, y] of path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) {
        const room = Math.min(x - left, y - top, left + width - x, top + height - y);
        assert.ok(room >= thickness / 2, `${type}: ${x} ${y}`);
      }
    }
  }
});

test('before the first answer the tiles show a dash, because not known is not the same as 0', async () => {
  const html = await draw('/src/map/FleetTiles.jsx', { fleet: null, kind: 'all', onKind() {} });
  assert.match(textOf(html), /^All vessels – No data yet Moving – 0\.5 knots or faster /);
  assert.doesNotMatch(html, /popover=/);
});

test('the quality panel puts each number under its own words', async () => {
  const html = await draw('/src/overview/Quality.jsx', { rows, scores: score({ planted: 1, caught: 2, missed: 3, markedByMistake: 20 }) });
  assert.equal(wordsOf(html), 'Rows loaded 22,316 Used 21,824 Marked, none deleted 492 Planted in the demo Caught By mistake Silent vessel 2 of 1 20');
  assert.match(textOf(html), /those ships were already quiet in the original data/);
});

test('without a planted list, the quality panel says why there is no score', async () => {
  const words = wordsOf(await draw('/src/overview/Quality.jsx', { rows, scores: score() }));
  assert.match(words, /492 Nobody knows which faults this data really has/);
  assert.doesNotMatch(words, /unknown|demo/);
});

test('the table of scores uses the words of the page, and without a planted list it only says why', async () => {
  const words = async (numbers) => wordsOf(await draw('/src/faults/ScoreTable.jsx', { scores: score({ countedIn: 'gaps', ...numbers }) }));
  assert.match(await words({ planted: 1, caught: 1, missed: 0, markedByMistake: 20 }), /Silent vessel counted in silences 1 1 0 20 /);
  assert.equal(await words({}), 'How well the checks work Nobody knows which faults this data really has, so the checks cannot be scored.');
});

test('the chart shows the numbers of the map beside the time on the clock', async () => {
  const range = { from: '2023-01-01T00:00:00Z', to: '2023-01-01T00:02:00Z' };
  const activity = [range.from, range.to].map((at) => ({ at, moving: 1, notMoving: 2, outOfDate: 3 }));
  const props = { activity, range, at: '2023-01-01T00:01:30Z', fleet: { moving: 90, still: 500, outOfDate: 74 } };
  assert.match(wordsOf(await draw('/src/overview/ActivityChart.jsx', props)), /^00:01:30 Not moving 500 Moving 90 Out of date 74 /);
});

test('the details say in everyday words what the vessel reported, and never guess', async () => {
  const range = { from: '2023-01-01T00:00:00Z', to: '2023-01-01T00:59:59Z' };
  const silences = [{ id: 1, from: '2023-01-01T00:20:17Z', to: '2023-01-01T00:41:28Z' }];
  const entry = { mmsi: '367683020', name: 'CAPT JIM', vesselType: 31, status: 'outOfDate', ageSeconds: 1183, speed: 6.5, course: 40, heading: null, reportedAt: '2023-01-01T00:20:17Z' };
  const details = (more) => draw('/src/map/VesselDetails.jsx', { mmsi: entry.mmsi, entry, range, silences: [], silencesFailed: false, onClose() {}, ...more }).then(wordsOf);

  assert.equal(await details({ silences }), [
    'Back to the list CAPT JIM Towing, radio number (MMSI) 367683020 Out of date',
    'No report for 19 min 43 s. The map shows where it last was, not where it is.',
    'Last report 00:20:17 UTC 19 min 43 s ago Speed 6.5 knots about 12 km/h',
    'Course 40° going north-east Heading not known where its bow points',
    'Silent for 20 minutes or more 00:20:17 to 00:41:28 UTC',
    'Striped on the timeline. This is from the whole recording, so it can be later than the time shown.',
  ].join(' '));
  const hidden = { mmsi: '566969000', name: 'THOR FEARLESS', reason: 'clockNotTrusted' };
  assert.equal(await details({ entry: hidden }), 'Back to the list THOR FEARLESS Radio number (MMSI) 566969000 Not shown The times this vessel reports do not fit the rest of the data, so it is kept off the map.');
  assert.match(await details({ entry: undefined }), /Vessel 367683020 This vessel is not in the data\.$/);
});
