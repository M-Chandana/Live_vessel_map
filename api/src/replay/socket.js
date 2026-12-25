import { WebSocketServer } from 'ws';
import { isFromOtherWebsite } from '../origin.js';
import { readTime } from '../times.js';
import { pictureAt, readRange, reportsBetween } from './positions.js';
import { createSession } from './session.js';

const TICK_MS = 250;
const PING_MS = 30_000;
const MAX_WAITING_BYTES = 1024 * 1024;
const MAX_BROWSERS = 200;
const MAX_MISTAKES = 20;
const MAX_WAITING_MESSAGES = 100; // The website sends at most five a second.

// Answers WS /replay on an existing web server. Returns a function that tells every open
// browser that the data has changed.
export function serveReplay(server, pool, { maxBrowsers = MAX_BROWSERS } = {}) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1000 });
  const sessions = new Set();
  const source = {
    range: () => readRange(pool),
    picture: (at) => pictureAt(pool, at),
    reports: (after, upTo) => reportsBetween(pool, after, upTo),
  };

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {}); // The browser left before the answer. Without this, the API would stop.
    const url = URL.parse(req.url, 'http://localhost');
    if (url?.pathname !== '/replay') return socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    if (isFromOtherWebsite(req)) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    if (sessions.size >= maxBrowsers) return socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
    return sockets.handleUpgrade(req, socket, head, (ws) => connect(ws, url.searchParams));
  });

  function connect(ws, options) {
    let mistakes = 0;
    const send = (message) => {
      if (ws.readyState !== ws.OPEN) return;
      ws.send(JSON.stringify(message));
      if (message.type === 'error' && ++mistakes >= MAX_MISTAKES) ws.close(1008, 'Too many mistakes');
    };
    const session = createSession({
      source,
      send,
      isBehind: () => ws.bufferedAmount > MAX_WAITING_BYTES,
      onFailure: (err) => {
        console.error(`Replay stopped: ${err.message || err.code}`);
        send({ type: 'error', error: 'The data could not be read. Try again in a minute.' });
        ws.close(1011);
      },
    });

    let answered = true;
    const ticking = setInterval(session.tick, TICK_MS);
    const pinging = setInterval(() => {
      if (!answered) return ws.terminate(); // The browser is gone without saying so.
      answered = false;
      return ws.ping();
    }, PING_MS);
    ws.on('pong', () => { answered = true; });
    ws.on('message', (data) => {
      if (session.waiting() >= MAX_WAITING_MESSAGES) return ws.close(1008, 'Too many messages');
      return session.receive(data.toString());
    });
    ws.on('error', (err) => console.error(`Replay connection: ${err.message}`));
    ws.on('close', () => {
      clearInterval(ticking);
      clearInterval(pinging);
      sessions.delete(session);
    });

    const at = options.has('at') ? readTime(options.get('at')) : undefined;
    if (at === null) send({ type: 'error', error: 'The time must look like 2023-01-01T00:40:00Z. Starting from the beginning.' });
    sessions.add(session);
    session.start({ at: at ?? undefined, rate: options.get('rate') === '10' ? 10 : 1, paused: options.get('paused') === 'true' });
  }

  return () => sessions.forEach((session) => session.refresh());
}
