import { addSeconds, keepInRange } from '../text/time.js';
import { applyMessage, EMPTY_VIEW } from './messages.js';

const OPENING_SECONDS = 10 * 60; // Most vessels have not reported yet in the first minutes.
const JUMP_INTERVAL_MS = 200; // Dragging the slider sends at most one jump in this time.
const RETRY_MS = [1000, 2000, 5000, 10000];

// Holds the connection to WS /replay and everything the map page shows. Kept apart from React so
// it can be tested alone. `openSocket` receives the address and returns a WebSocket.
export function createReplay({ openSocket, at = null }) {
  // `target` is a time asked for but not on screen yet. `problem` is the last error from the server.
  let state = { ...EMPTY_VIEW, status: 'connecting', target: at, problem: null };
  let socket = null;
  let requested = null; // The time in the address of the current connection.
  let latestJump = 0;
  let failures = 0;
  let retryTimer = null;
  let jumpTimer = null;
  let jumpWaiting = false;
  let chooseOpening = at === null;
  const listeners = new Set();

  function update(changes) {
    state = { ...state, ...changes };
    listeners.forEach((listener) => listener());
  }

  // Also used after a lost connection, so it asks for the time, speed and playing state on screen.
  function connect() {
    const query = new URLSearchParams();
    const time = state.target ?? state.at;
    if (time) query.set('at', time);
    requested = time;
    if (state.rate !== 1) query.set('rate', state.rate);
    if (!state.playing) query.set('paused', 'true');
    latestJump = 0; // The server counts from 0 on every connection.
    socket = openSocket(`/replay?${query}`);
    socket.onmessage = (event) => receive(JSON.parse(event.data));
    socket.onclose = retryLater;
  }

  function retryLater() {
    stopJumpTimer();
    update({ status: 'lost' });
    retryTimer = setTimeout(connect, RETRY_MS[Math.min(failures, RETRY_MS.length - 1)]);
    failures += 1;
  }

  function receive(message) {
    if (message.type === 'error') {
      // Something was not carried out, perhaps a jump. Connecting again, at the time asked for,
      // brings both sides back in step.
      update({ problem: message.error });
      socket.close();
      return;
    }
    const isAnswer = message.type === 'picture' && message.jump >= latestJump;
    const view = applyMessage(state, message, latestJump);
    if (!isAnswer) return update(view);

    // A jump asked for while this connection was being made is not in its address.
    const missed = state.status !== 'open' && state.target !== requested ? state.target : null;
    failures = 0;
    update({ ...view, status: 'open', target: jumpWaiting ? state.target : null, problem: null });
    if (missed) {
      chooseOpening = false;
      jump(missed);
    } else if (chooseOpening && view.range) {
      chooseOpening = false;
      jump(addSeconds(view.range.from, OPENING_SECONDS));
    }
  }

  function send(message) {
    if (state.status === 'open') socket.send(JSON.stringify(message));
  }

  function sendJump() {
    latestJump += 1;
    send({ type: 'jump', at: state.target, jump: latestJump });
    jumpTimer = setTimeout(() => {
      jumpTimer = null;
      if (jumpWaiting) sendJump();
    }, JUMP_INTERVAL_MS);
    jumpWaiting = false;
  }

  function jump(time) {
    update({ target: keepInRange(time, state.range) });
    if (state.status !== 'open') return; // The next connection starts at the target.
    if (jumpTimer) jumpWaiting = true;
    else sendJump();
  }

  function stopJumpTimer() {
    clearTimeout(jumpTimer);
    jumpTimer = null;
    jumpWaiting = false;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start: connect,
    stop() {
      clearTimeout(retryTimer);
      stopJumpTimer();
      socket.onclose = null;
      socket.onmessage = null;
      socket.close();
    },
    play: () => send({ type: 'play' }),
    pause: () => send({ type: 'pause' }),
    setRate: (rate) => send({ type: 'rate', rate }),
    jump,
  };
}
