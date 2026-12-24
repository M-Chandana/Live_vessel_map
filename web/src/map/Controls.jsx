import { useId, useState } from 'react';
import { addSeconds, clockText, dateText, readJump, secondsBetween } from '../text/time.js';

const RATES = [1, 10];

export default function Controls({ view, replay }) {
  const { at, range, playing, rate, status, target } = view;
  const usable = status === 'open' && range !== null;

  return (
    <section className="controls" aria-label="Replay controls">
      <button type="button" className="play" disabled={!usable} onClick={playing ? replay.pause : replay.play}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d={playing ? 'M4 3h4v14H4z M12 3h4v14h-4z' : 'M5 2 L18 10 L5 18 Z'} />
        </svg>
        {playing ? 'Pause' : 'Play'}
      </button>

      <p className="clock">
        <span className="clock-time">{at ? clockText(at) : '--:--:--'} <abbr title="Universal time, not local time">UTC</abbr></span>
        <span className="clock-date">{at ? `Replay of ${dateText(at)}` : 'No time yet'}</span>
      </p>

      <TimeSlider range={range} time={target ?? at} disabled={!usable} onJump={replay.jump} />
      <JumpForm at={at} range={range} disabled={!usable} onJump={replay.jump} />

      <div className="rates" role="group" aria-label="Speed">
        {RATES.map((value) => (
          <button key={value} type="button" disabled={!usable} aria-pressed={rate === value} onClick={() => replay.setRate(value)}>
            {value}x
          </button>
        ))}
      </div>
    </section>
  );
}

function TimeSlider({ range, time, disabled, onJump }) {
  const length = range ? secondsBetween(range.from, range.to) : 0;
  return (
    <div className="slider">
      <input
        type="range"
        aria-label="Replay time"
        aria-valuetext={time ? `${clockText(time)} UTC` : undefined}
        min={0}
        max={length}
        value={range ? secondsBetween(range.from, time) : 0}
        disabled={disabled}
        onChange={(event) => onJump(addSeconds(range.from, Number(event.target.value)))}
      />
      <div className="slider-ends">
        <span>{range ? clockText(range.from) : ''}</span>
        <span>{range ? clockText(range.to) : ''}</span>
      </div>
    </div>
  );
}

function JumpForm({ at, range, disabled, onJump }) {
  const id = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState(null);

  function submit(event) {
    event.preventDefault();
    const result = readJump(text, { at, range });
    setError(result.error ?? null);
    if (result.time) onJump(result.time);
  }

  return (
    <form className="jump" onSubmit={submit} noValidate>
      <label htmlFor={id}>Go to time</label>
      <input
        id={id}
        value={text}
        placeholder="00:40"
        autoComplete="off"
        disabled={disabled}
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" disabled={disabled}>Go</button>
      {error && <p id={`${id}-error`} className="field-error" role="alert">{error}</p>}
    </form>
  );
}
