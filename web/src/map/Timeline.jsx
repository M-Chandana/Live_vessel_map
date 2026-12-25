import { addSeconds, momentText, secondsBetween } from '../text/time.js';
import { timeMarks } from './timeline.js';

// The slider, the round times below it, and the silences of the selected vessel.
export default function Timeline({ range, time, silences, disabled, onJump }) {
  const length = range ? secondsBetween(range.from, range.to) : 0;
  const position = range ? secondsBetween(range.from, time) : 0;
  const share = (seconds) => `${length ? (seconds / length) * 100 : 0}%`;

  return (
    <div className="timeline">
      <div className="track">
        <div className="track-played" style={{ width: share(position) }} />
        {silences.map(({ id, at, length: seconds }) => (
          <div key={id} className="track-silence" style={{ left: share(at), width: share(seconds) }} />
        ))}
      </div>
      <input
        type="range"
        aria-label="Replay time"
        aria-valuetext={range && time ? `${momentText(time, range)} UTC` : undefined}
        min={0}
        max={length}
        value={position}
        disabled={disabled}
        onChange={(event) => onJump(addSeconds(range.from, Number(event.target.value)))}
      />
      <div className="time-marks" aria-hidden="true">
        {range && timeMarks(range).map(({ at, text }) => <span key={at} style={{ left: share(at) }}>{text}</span>)}
      </div>
    </div>
  );
}
