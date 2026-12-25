import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { serveReplay } from '../src/replay/socket.js';

const ask = (url, headers, options) => {
  const server = new EventEmitter();
  serveReplay(server, null, options);
  const socket = new PassThrough();
  server.emit('upgrade', { url, headers }, socket, Buffer.alloc(0));
  return socket;
};

test('a browser that leaves while it is being refused does not stop the API', () => {
  const refusals = [
    [404, ask('/nothing', { host: 'localhost:8080' })],
    [403, ask('/replay', { host: 'localhost:8080', origin: 'https://example.com' })],
    [503, ask('/replay', { host: 'localhost:8080' }, { maxBrowsers: 0 })],
  ];
  for (const [status, socket] of refusals) {
    assert.match(socket.read().toString(), new RegExp(`^HTTP/1.1 ${status} `));
    socket.emit('error', new Error('read ECONNRESET')); // Throws if nobody listens.
  }
});
