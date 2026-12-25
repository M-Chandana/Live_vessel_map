import { useMemo, useState } from 'react';
import Mark from '../components/Mark.jsx';
import { timeMarks } from '../map/timeline.js';
import { addSeconds, momentText, secondsBetween } from '../text/time.js';
import { countText, MARK_TEXT } from '../text/words.js';
import { BANDS, bandPaths, nearestStep, scale, totalOf } from './activity.js';

// How many vessels there were of each kind over the whole recording. The part after the clock is
// faint. The numbers above it are those on the map. Pointing at the chart shows the closest step
// instead, and pressing goes there.
export default function ActivityChart({ activity, range, at, fleet, onJump }) {
  const [pointed, setPointed] = useState(null);
  const length = secondsBetween(range.from, range.to);
  const ticks = useMemo(() => scale(Math.max(...activity.map(totalOf))), [activity]);
  const top = ticks.at(-1);
  const bands = useMemo(() => bandPaths(activity, range, top), [activity, range, top]);
  const times = useMemo(() => chartTimes(range), [range]);
  if (activity.length < 2) return <p className="note">All reports are from one moment, so there is nothing to draw.</p>;

  const now = { at, moving: fleet.moving, notMoving: fleet.still, outOfDate: fleet.outOfDate };
  const shown = pointed ?? now;
  const share = (seconds) => `${(seconds / length) * 100}%`;
  const across = (time) => share(secondsBetween(range.from, time));
  const upTo = (value) => `${(value / top) * 100}%`;

  function stepUnder(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const place = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1);
    return nearestStep(activity, addSeconds(range.from, Math.round(place * length)));
  }

  return (
    <>
      <ul className="chart-key">
        <li className="chart-time">{momentText(shown.at, range)}</li>
        {BANDS.toReversed().map(({ key, mark }) => (
          <li key={key}><Mark type={mark} />{MARK_TEXT[mark]} <strong>{countText(shown[key])}</strong></li>
        ))}
      </ul>
      <div className="chart">
        <div className="chart-scale" aria-hidden="true">
          {ticks.map((value) => <span key={value} style={{ bottom: upTo(value) }}>{countText(value)}</span>)}
        </div>
        <div
          className="plot"
          role="img"
          aria-label={describe(range)}
          onPointerMove={(event) => setPointed(stepUnder(event))}
          onPointerLeave={() => setPointed(null)}
          onClick={(event) => onJump(stepUnder(event).at)}
        >
          {ticks.map((value) => <i key={value} className="plot-line" style={{ bottom: upTo(value) }} />)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {bands.map(({ mark, line, area }) => (
              <g key={mark} className={`band-${mark}`}>
                <path className="band" d={area} />
                <path className="band-top" d={line} />
              </g>
            ))}
          </svg>
          <i className="plot-later" style={{ left: across(at) }} />
          <i className="plot-now" style={{ left: across(at) }} />
          {pointed && <i className="plot-pointed" style={{ left: across(pointed.at) }} />}
        </div>
        <div className="chart-times" aria-hidden="true">
          {times.map((mark) => <span key={mark.at} style={{ left: share(mark.at) }}>{mark.text}</span>)}
        </div>
      </div>
    </>
  );
}

// For readers who cannot see the chart.
function describe(range) {
  return `Chart of the number of vessels from ${momentText(range.from, range)} to ${momentText(range.to, range)}. `
    + 'The tiles above the map have the numbers for the time on the clock.';
}

// Dates are longer than clock times, so only every second one fits.
function chartTimes(range) {
  const marks = timeMarks(range);
  return marks.some(({ text }) => text.length > 5) ? marks.filter((_, i) => i % 2 === 0) : marks;
}
