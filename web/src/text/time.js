// Times travel as text such as 2023-01-01T00:40:00Z and are always shown in UTC.
import { formatUtc, parseUtc } from '../../../shared/time.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const OPENING_SECONDS = 10 * 60; // Most vessels have not reported yet in the first minutes.
const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const toTime = (ms) => `${formatUtc(ms)}Z`;

export const addSeconds = (time, seconds) => toTime(Date.parse(time) + seconds * 1000);
export const secondsBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 1000;
export const clockText = (time) => time.slice(11, 19);
export const dateText = (time) => DATE.format(Date.parse(time));
export const dayText = (time) => dateText(time).replace(/ \d{4}$/, '');

// A clock time, with the day as well if the data covers more than one day.
export function momentText(time, range) {
  return dateText(range.from) === dateText(range.to) ? clockText(time) : `${clockText(time)} on ${dayText(time)}`;
}

function rangeText({ from, to }) {
  if (dateText(from) === dateText(to)) return `${clockText(from)} to ${clockText(to)} UTC on ${dateText(from)}`;
  return `${clockText(from)} on ${dateText(from)} to ${clockText(to)} on ${dateText(to)}, in UTC`;
}

export function keepInRange(time, range) {
  if (!range) return time;
  const ms = Math.min(Math.max(Date.parse(time), Date.parse(range.from)), Date.parse(range.to));
  return toTime(ms);
}

// The time at which a recording opens.
export const openingTime = (range) => keepInRange(addSeconds(range.from, OPENING_SECONDS), range);

// Reads a full time such as 2023-01-01T00:40:00Z. Without a zone it is UTC. Returns null if unreadable.
export function readTime(text) {
  const withoutZone = text.trim().replace(/Z$/i, '').replace(' ', 'T');
  const ms = parseUtc(/T\d{2}:\d{2}$/.test(withoutZone) ? `${withoutZone}:00` : withoutZone);
  return ms === null ? null : toTime(ms);
}

// Reads what a person types to jump: 00:40, 0:40:30 or a full time. Returns { time } or { error }.
export function readJump(text, { at, range }) {
  const covered = `The data covers ${rangeText(range)}.`;
  const isCovered = (ms) => ms >= Date.parse(range.from) && ms <= Date.parse(range.to);

  const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text.trim());
  if (!clock) {
    const time = readTime(text);
    if (time === null) return { error: 'Type a time such as 00:40.' };
    return isCovered(Date.parse(time)) ? { time } : { error: covered };
  }

  const [hours, minutes, seconds] = clock.slice(1).map((part) => Number(part ?? 0));
  if (hours > 23 || minutes > 59 || seconds > 59) return { error: 'Type a time such as 00:40.' };

  // The day shown now is tried first, then every other day in the data.
  const midnight = (time) => Math.floor(Date.parse(time) / DAY_MS) * DAY_MS;
  const sinceMidnight = ((hours * 60 + minutes) * 60 + seconds) * 1000;
  const days = [midnight(at)];
  for (let day = midnight(range.from); day <= Date.parse(range.to); day += DAY_MS) days.push(day);
  const day = days.find((start) => isCovered(start + sinceMidnight));
  return day === undefined ? { error: covered } : { time: toTime(day + sinceMidnight) };
}
