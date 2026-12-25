import { readTime, toUtc } from '../times.js';

const RATES = [1, 10];

// The replay clock of one browser. `source` reads the data, `send` delivers a message, and
// `isBehind` says whether earlier messages are still waiting to be delivered.
// Everything runs one step at a time, so a jump can never mix with a half-finished step.
export function createSession({ source, send, isBehind = () => false, onFailure, now = Date.now }) {
  let range = null;
  let at = null; // The last time sent to the browser.
  let playing = false;
  let rate = 1;
  let jump = 0;
  let playedFrom = null; // Real time and replay time when playback last started.
  let wasBehind = false;
  let nextJump = null;
  let steps = Promise.resolve();
  let waiting = 0;

  function fail(err) {
    playing = false; // Nothing more is read after a failure.
    nextJump = null;
    onFailure(err);
  }
  const run = (step) => {
    waiting++;
    steps = steps.then(step).catch(fail).finally(() => { waiting--; });
    return steps;
  };
  const clock = () => ({ jump, at: at === null ? null : toUtc(at), playing, rate });
  const sendState = () => send({ type: 'state', ...clock() });
  const startClock = (replay = at) => { playedFrom = { real: now(), replay }; };
  const playedTo = () => playedFrom.replay + (now() - playedFrom.real) * rate;
  const withinRange = (time) => Math.min(Math.max(time, range.from), range.to);

  async function sendPicture() {
    const picture = range ? await source.picture(at) : { range: null, imports: 0, vessels: [], notShown: [] };
    send({ type: 'picture', ...picture, ...clock() });
    wasBehind = false;
    startClock(); // Reading the picture must not use up replay time.
  }

  // While earlier messages are still on their way, the jump waits. A tick tries again.
  async function carryOutJump() {
    if (!nextJump || isBehind()) return; // Without a next jump, a newer one was already carried out.
    const { time, number } = nextJump;
    nextJump = null;
    jump = number;
    if (range) at = withinRange(time);
    await sendPicture();
  }

  const commands = {
    play: () => run(async () => {
      if (!range) return send({ type: 'error', error: 'There is nothing to play. Load a file first.' });
      if (playing) return sendState();
      playing = true;
      if (at === range.to) {
        at = range.from;
        return sendPicture();
      }
      startClock();
      return sendState();
    }),
    pause: () => run(() => {
      playing = false;
      sendState();
    }),
    rate: (message) => {
      if (!RATES.includes(message.rate)) return send({ type: 'error', error: 'The speed must be 1 or 10.' });
      return run(() => {
        const reached = playing ? playedTo() : at; // Keeps the part of a step already played.
        rate = message.rate;
        startClock(reached);
        sendState();
      });
    },
    jump: (message) => {
      const time = readTime(message.at);
      if (time === null) return send({ type: 'error', error: 'The time must look like 2023-01-01T00:40:00Z.' });
      if (!Number.isSafeInteger(message.jump)) return send({ type: 'error', error: 'A jump needs a whole number in "jump".' });
      nextJump = { time, number: message.jump };
      return run(carryOutJump);
    },
  };

  return {
    waiting: () => waiting, // Steps not carried out yet.

    start: (options) => run(async () => {
      range = await source.range();
      if (range) at = withinRange(options.at ?? range.from);
      rate = options.rate;
      playing = range !== null && !options.paused;
      await sendPicture();
    }),

    receive(text) {
      let message;
      try {
        message = JSON.parse(text);
      } catch { /* Answered below. */ }
      const command = Object.hasOwn(commands, message?.type) && commands[message.type];
      if (!command) return send({ type: 'error', error: 'Send JSON with a type: play, pause, rate or jump.' });
      return command(message);
    },

    // Called several times a second. Sends everything reported since the last time sent.
    tick() {
      if (waiting > 0) return undefined;
      if (nextJump) return run(carryOutJump);
      if (!playing) return wasBehind && !isBehind() ? run(sendPicture) : undefined;
      return run(async () => {
        if (isBehind()) {
          wasBehind = true;
          return;
        }
        const target = withinRange(Math.floor(playedTo() / 1000) * 1000);
        if (target <= at && at !== range.to) return;

        const reports = wasBehind ? null : await source.reports(at, target);
        at = target;
        if (at === range.to) playing = false;
        if (reports) send({ type: 'reports', reports, ...clock() });
        else await sendPicture();
        if (!playing) sendState();
      });
    },

    // Another file was loaded, so earlier reports may have appeared.
    refresh: () => run(async () => {
      range = await source.range();
      if (range) at = withinRange(at ?? range.from);
      if (isBehind()) wasBehind = true; // A tick sends the new picture later.
      else await sendPicture();
    }),
  };
}
