// The drawing part of the activity chart, apart from React. Every place is a share from 0 to 100.
import { secondsBetween } from '../text/time.js';

// From the bottom up. Out of date lies on the base line, where its height is easiest to read.
// `key` is the name in the answer of GET /summary, and `mark` the name on this website.
export const BANDS = [
  { key: 'outOfDate', mark: 'outOfDate' },
  { key: 'moving', mark: 'moving' },
  { key: 'notMoving', mark: 'still' },
];

export const totalOf = (step) => step.moving + step.notMoving + step.outOfDate;

// Round numbers for the scale, from 0 to just above the highest total. At most five.
export function scale(total) {
  const highest = Math.max(total, 1);
  const size = 10 ** Math.floor(Math.log10(highest));
  const step = [0.2, 0.5, 1, 2, 5].map((part) => part * size).find((value) => value >= 1 && highest / value <= 4);
  const ticks = [];
  for (let value = 0; value < highest + step; value += step) ticks.push(value);
  return ticks;
}

// One shape for each band, and the line on top of it, as SVG paths.
export function bandPaths(activity, range, top) {
  const length = secondsBetween(range.from, range.to);
  const across = (at) => round((secondsBetween(range.from, at) / length) * 100);
  const down = (count) => round(100 - (count / top) * 100);
  const place = ({ at }, count) => `${across(at)} ${down(count)}`;

  let floor = activity.map(() => 0);
  return BANDS.map(({ key, mark }) => {
    const roof = activity.map((step, i) => floor[i] + step[key]);
    const line = `M${activity.map((step, i) => place(step, roof[i])).join(' L')}`;
    const back = activity.map((step, i) => place(step, floor[i])).reverse();
    floor = roof;
    return { mark, line, area: `${line} L${back.join(' L')} Z` };
  });
}

const round = (value) => Number(value.toFixed(2));

// The step closest to a time.
export function nearestStep(activity, time) {
  const distance = ({ at }) => Math.abs(secondsBetween(at, time));
  return activity.reduce((best, step) => (distance(step) < distance(best) ? step : best));
}
