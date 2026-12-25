import '../styles/controls.css';
import { clockText, dateText } from '../text/time.js';
import JumpForm from './JumpForm.jsx';
import Timeline from './Timeline.jsx';

const SPEEDS = [1, 10];

// Play, the clock, the timeline, "Go to time" and the speed. `replay` starts, stops and sets the speed.
export default function Controls({ view, silences, replay, onJump }) {
  const { at, range, playing, rate, status, target } = view;
  const disabled = status !== 'open' || range === null;

  return (
    <section className="controls" aria-label="Replay controls">
      <button type="button" className="play primary" disabled={disabled} onClick={playing ? replay.pause : replay.play}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d={playing ? 'M4 3h4v14H4z M12 3h4v14h-4z' : 'M5 2 L18 10 L5 18 Z'} />
        </svg>
        {playing ? 'Pause' : 'Play'}
      </button>

      <p className="clock">
        <span className="clock-time">
          {at ? clockText(at) : '--:--:--'} <abbr title="Universal time, not local time">UTC</abbr>
        </span>
        <span className="clock-date">{at ? `Replay of ${dateText(at)}, not live` : 'No time yet'}</span>
      </p>

      <Timeline range={range} time={target ?? at} silences={silences} disabled={disabled} onJump={onJump} />
      <JumpForm at={at} range={range} disabled={disabled} onJump={onJump} />

      <div className="speed" role="group" aria-labelledby="speed">
        <span id="speed">Speed</span>
        <div className="speed-switch">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              disabled={disabled}
              aria-pressed={rate === value}
              onClick={() => replay.setRate(value)}
            >
              {value}x
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
