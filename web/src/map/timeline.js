import { clockText, dayText, secondsBetween } from '../text/time.js';

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;
const STEPS = [1, 5, 10, 15, 30, 60, 120, 180, 360, 720].map((minutes) => minutes * MINUTE);
const MOST_MARKS = 7;

// Round times to write under the timeline, as { at, text }. `at` counts seconds from the start.
export function timeMarks(range) {
  const length = secondsBetween(range.from, range.to);
  const step = STEPS.find((seconds) => length / seconds < MOST_MARKS) ?? Math.ceil(length / MOST_MARKS / DAY) * DAY;
  const start = Date.parse(range.from) / 1000;
  const marks = [];
  for (let time = Math.ceil(start / step) * step; time <= start + length; time += step) {
    const utc = new Date(time * 1000).toISOString();
    const isNewDay = time % DAY === 0 && (step === DAY || marks.length > 0);
    marks.push({ at: time - start, text: step > DAY || isNewDay ? dayText(utc) : clockText(utc).slice(0, 5) });
  }
  return marks;
}

// The times without a report from a vessel, from its entries in the fault report. `at` and `length`
// are in seconds from the start of the data. One that did not come back is silent until the data stops,
// which can be before the end if files of different days are loaded.
export function silencesOf(faults, range) {
  const length = secondsBetween(range.from, range.to);
  const place = (time) => Math.min(Math.max(secondsBetween(range.from, time), 0), length);
  return faults
    .filter(({ type }) => type === 'silentVessel' || type === 'stoppedReporting')
    .map(({ id, from, to, dataStopsAt }) => {
      const at = place(from);
      return { id, from, to, dataStopsAt, at, length: place(to ?? dataStopsAt) - at };
    });
}
