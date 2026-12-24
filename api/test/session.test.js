import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSession } from '../src/replay/session.js';
import { toUtc } from '../src/times.js';

const FROM = Date.parse('2023-01-01T00:00:00Z');
const seconds = (n) => FROM + n * 1000;

// A session whose real time moves only when told to, over 60 minutes of data.
async function start(options = {}, overrides = {}, onFailure = (err) => { throw err; }) {
  const sent = [];
  const asked = [];
  let real = 0;
  const state = { range: { from: FROM, to: seconds(3600) }, behind: false };
  const session = createSession({
    source: {
      range: async () => state.range,
      picture: async (at) => ({ range: 'range', vessels: [`at ${toUtc(at)}`], notShown: [] }),
      reports: async (after, upTo) => { asked.push([after, upTo]); return []; },
      ...overrides,
    },
    send: (message) => sent.push(message),
    isBehind: () => state.behind,
    onFailure,
    now: () => real,
  });
  await session.start({ rate: 1, paused: false, ...options });
  const pass = async (realSeconds) => { real += realSeconds * 1000; await session.tick(); };
  const say = (message) => session.receive(JSON.stringify(message));
  return { session, sent, asked, state, pass, say, last: () => sent.at(-1), advanceClock: (s) => { real += s * 1000; } };
}

test('with no options it plays from the start at normal speed', async () => {
  const { sent, asked, pass } = await start();
  assert.deepEqual([sent[0].type, sent[0].at, sent[0].playing, sent[0].rate], ['picture', '2023-01-01T00:00:00Z', true, 1]);
  await pass(1);
  await pass(0.5);
  await pass(0.5);
  assert.deepEqual(asked, [[seconds(0), seconds(1)], [seconds(1), seconds(2)]], 'no time is skipped or repeated');
});

test('10x covers ten times as much, and changing speed or pausing never makes time leap', async () => {
  const { asked, pass, say, advanceClock } = await start();
  await say({ type: 'rate', rate: 10 });
  await pass(1);
  await say({ type: 'pause' });
  await pass(100);
  await say({ type: 'play' });
  await pass(1);
  advanceClock(0.25);
  await say({ type: 'rate', rate: 1 });
  await pass(1);
  // A quarter of a second at 10x is 2.5 seconds, and one more second follows at 1x.
  assert.deepEqual(asked, [[seconds(0), seconds(10)], [seconds(10), seconds(20)], [seconds(20), seconds(23)]]);
});

test('playback stops at the end, and play starts again from the beginning', async () => {
  const { sent, pass, say, last } = await start({ at: seconds(3599) });
  await pass(5);
  assert.deepEqual(sent.slice(-2).map((m) => [m.type, m.at, m.playing]), [['reports', '2023-01-01T01:00:00Z', false], ['state', '2023-01-01T01:00:00Z', false]]);
  const count = sent.length;
  await pass(5);
  assert.equal(sent.length, count, 'nothing more is sent');
  await say({ type: 'play' });
  assert.deepEqual([last().type, last().at, last().playing], ['picture', '2023-01-01T00:00:00Z', true]);
});

test('a jump answers with its own number, and only the latest of many quick jumps is read', async () => {
  const { sent, say, pass } = await start({ paused: true });
  sent.length = 0;
  await Promise.all([1, 2, 3].map((jump) => say({ type: 'jump', jump, at: `2023-01-01T00:${jump}0:00Z` })));
  assert.deepEqual(sent.map((m) => [m.type, m.jump, m.at]), [['picture', 3, '2023-01-01T00:30:00Z']]);
  await say({ type: 'jump', jump: 4, at: '2025-01-01T00:00:00Z' });
  assert.equal(sent.at(-1).at, '2023-01-01T01:00:00Z', 'outside the data goes to the nearest end');
  await pass(5);
  assert.equal(sent.length, 2, 'a jump while paused stays paused');
});

test('a slow picture does not use up replay time', async () => {
  let session = null;
  session = await start({}, { picture: async () => { session?.advanceClock(30); return { vessels: [], notShown: [] }; } });
  await session.say({ type: 'jump', jump: 1, at: '2023-01-01T00:10:00Z' });
  await session.pass(1);
  assert.equal(session.last().at, '2023-01-01T00:10:01Z');
});

test('a browser that falls behind gets one new picture, not a queue', async () => {
  const { sent, state, pass, last } = await start();
  state.behind = true;
  for (let i = 0; i < 20; i++) await pass(1);
  assert.equal(sent.length, 1);
  state.behind = false;
  await pass(1);
  assert.deepEqual([sent.length, last().type, last().at], [2, 'picture', '2023-01-01T00:00:21Z']);
});

test('bad messages are answered and change nothing', async () => {
  const { sent, session, say } = await start({ paused: true });
  sent.length = 0;
  for (const text of ['hello', '[]', 'null', '{"type":"constructor"}', '{"type":"rate","rate":100}', '{"type":"jump","jump":1,"at":"noon"}', '{"type":"jump","at":"2023-01-01T00:10:00Z"}']) {
    await session.receive(text);
    assert.equal(sent.at(-1).type, 'error', text);
  }
  assert.equal(sent.length, 7);
  await say({ type: 'pause' });
  assert.deepEqual([sent.at(-1).at, sent.at(-1).jump], ['2023-01-01T00:00:00Z', 0]);
});

test('without data it says so, and shows data as soon as a file is loaded', async () => {
  let range = null;
  const setup = await start({}, { range: async () => range });
  assert.deepEqual([setup.last().type, setup.last().at, setup.last().vessels], ['picture', null, []]);
  await setup.say({ type: 'play' });
  assert.match(setup.last().error, /Load a file first/);
  range = setup.state.range;
  await setup.session.refresh();
  assert.equal(setup.last().at, '2023-01-01T00:00:00Z');
});

test('repeating play or the speed does not hold time back', async () => {
  const { asked, say, advanceClock, pass } = await start();
  for (let i = 0; i < 10; i++) {
    advanceClock(0.5);
    await say(i % 2 ? { type: 'play' } : { type: 'rate', rate: 1 });
  }
  await pass(0);
  assert.deepEqual(asked, [[seconds(0), seconds(5)]]);
});

test('a slow browser that keeps jumping gets only the last jump, also while paused', async () => {
  const { sent, state, say, pass } = await start({ paused: true });
  sent.length = 0;
  state.behind = true;
  for (let jump = 1; jump <= 50; jump++) await say({ type: 'jump', jump, at: `2023-01-01T00:${String(jump).padStart(2, '0')}:00Z` });
  await pass(1);
  assert.equal(sent.length, 0);
  state.behind = false;
  await pass(1);
  await pass(1);
  assert.deepEqual(sent.map((m) => [m.type, m.jump, m.at]), [['picture', 50, '2023-01-01T00:50:00Z']]);
});

test('when the data cannot be read, it fails once and then stays quiet', async () => {
  const failures = [];
  const { pass } = await start({}, { picture: async () => { throw new Error('no database'); } }, (err) => failures.push(err.message));
  for (let i = 0; i < 5; i++) await pass(1);
  assert.deepEqual(failures, ['no database']);
});

test('after a file is loaded, a slow browser gets the new picture once it has caught up', async () => {
  for (const paused of [true, false]) {
    const { sent, state, session, pass } = await start({ paused });
    sent.length = 0;
    state.behind = true;
    await session.refresh();
    await session.refresh();
    await pass(20);
    assert.equal(sent.length, 0);
    state.behind = false;
    await pass(1);
    assert.deepEqual(sent.map((m) => [m.type, m.at]), [['picture', paused ? '2023-01-01T00:00:00Z' : '2023-01-01T00:00:21Z']]);
  }
});
