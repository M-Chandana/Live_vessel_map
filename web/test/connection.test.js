import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { createReplay } from '../src/replay/connection.js';

const range = { from: '2023-01-01T00:00:00Z', to: '2023-01-01T00:59:59Z' };
const at = (clock) => `2023-01-01T${clock}Z`;
let sockets;
let replay;

// Stands in for the server's side of one connection.
class FakeSocket {
  constructor(address) {
    this.query = new URL(address, 'http://localhost').searchParams;
    this.sent = [];
  }
  send(text) { this.sent.push(JSON.parse(text)); }
  close() { this.onclose?.(); }
  say(type, time, jump, more = {}) {
    const extra = type === 'picture' ? { range, vessels: [], notShown: [] } : { reports: [] };
    this.onmessage({ data: JSON.stringify({ type, at: time, jump, playing: false, rate: 1, ...extra, ...more }) });
  }
}

function open(options) {
  sockets = [];
  replay = createReplay({ openSocket: (address) => sockets[sockets.push(new FakeSocket(address)) - 1], ...options });
  replay.start();
  return sockets[0];
}

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout'] });
});

test('without a time it connects paused and opens 10 minutes into the data', () => {
  const socket = open();
  assert.equal(socket.query.toString(), 'paused=true');
  socket.say('picture', range.from, 0);
  assert.deepEqual(socket.sent, [{ type: 'jump', at: at('00:10:00'), jump: 1 }]);
});

test('with a time it opens exactly there', () => {
  const socket = open({ at: at('00:41:27') });
  assert.equal(socket.query.get('at'), at('00:41:27'));
  socket.say('picture', at('00:41:27'), 0);
  assert.deepEqual(socket.sent, []);
  assert.deepEqual([replay.getState().status, replay.getState().target], ['open', null]);
});

test('late messages from before a jump are ignored', () => {
  const socket = open({ at: at('00:10:00') });
  socket.say('picture', at('00:10:00'), 0);
  replay.jump(at('00:40:00'));
  socket.say('reports', at('00:10:01'), 0);
  socket.say('picture', at('00:10:02'), 0);
  assert.deepEqual([replay.getState().at, replay.getState().target], [at('00:10:00'), at('00:40:00')]);
  socket.say('picture', at('00:40:00'), 1);
  assert.deepEqual([replay.getState().at, replay.getState().target], [at('00:40:00'), null]);
});

test('dragging the slider sends few jumps, and always the last one', () => {
  const socket = open({ at: at('00:10:00') });
  socket.say('picture', at('00:10:00'), 0);
  for (let second = 10; second < 60; second++) {
    replay.jump(at(`00:30:${second}`));
    mock.timers.tick(10);
  }
  mock.timers.tick(1000);
  assert.ok(socket.sent.length <= 4, `${socket.sent.length} jumps in half a second`);
  assert.equal(socket.sent.at(-1).at, at('00:30:59'));
  assert.deepEqual(socket.sent.map(({ jump }) => jump), socket.sent.map((_, index) => index + 1));
});

test('a jump outside the data goes to the nearest end', () => {
  const socket = open({ at: at('00:10:00') });
  socket.say('picture', at('00:10:00'), 0);
  replay.jump(at('05:30:00'));
  assert.equal(socket.sent[0].at, range.to);
});

test('after a lost connection it returns to the same time, speed and playing state', () => {
  const first = open({ at: at('00:10:00') });
  first.say('picture', at('00:20:00'), 0, { playing: true, rate: 10 });
  replay.jump(at('00:30:00'));
  first.say('picture', at('00:30:00'), 1, { playing: true, rate: 10 });
  first.close();
  assert.deepEqual([replay.getState().status, replay.getState().at], ['lost', at('00:30:00')]);

  mock.timers.tick(1000);
  assert.deepEqual(Object.fromEntries(sockets[1].query), { at: at('00:30:00'), rate: '10' });
  sockets[1].say('picture', at('00:30:00'), 0, { playing: true, rate: 10 }); // The server counts from 0 again.
  assert.equal(replay.getState().status, 'open');
});

test('a jump asked for while disconnected is where the next connection starts', () => {
  const first = open({ at: at('00:10:00') });
  first.say('picture', at('00:10:00'), 0);
  first.close();
  replay.jump(at('00:50:00'));
  mock.timers.tick(1000);
  assert.equal(sockets[1].query.get('at'), at('00:50:00'));
});

test('an error from the server is shown and the connection is made again', () => {
  const first = open({ at: at('00:10:00') });
  first.say('picture', at('00:10:00'), 0);
  first.onmessage({ data: '{"type":"error","error":"The data could not be read."}' });
  assert.equal(replay.getState().problem, 'The data could not be read.');
  mock.timers.tick(1000);
  sockets[1].say('picture', at('00:10:00'), 0);
  assert.equal(replay.getState().problem, null);
});

test('stopping does not connect again', () => {
  open();
  replay.stop();
  mock.timers.tick(60_000);
  assert.equal(sockets.length, 1);
});

test('a jump asked for while a new connection is being made is not lost', () => {
  const socket = open({ at: at('00:20:00') });
  socket.say('picture', at('00:20:00'), 0);
  socket.close();
  mock.timers.tick(1000);
  replay.jump(at('00:50:00')); // The new connection already asked for 00:20.
  sockets[1].say('picture', at('00:20:00'), 0);
  assert.deepEqual(sockets[1].sent, [{ type: 'jump', at: at('00:50:00'), jump: 1 }]);
  assert.equal(replay.getState().target, at('00:50:00'));
  sockets[1].say('picture', at('00:50:00'), 1);
  assert.deepEqual([replay.getState().at, replay.getState().target], [at('00:50:00'), null]);
});
