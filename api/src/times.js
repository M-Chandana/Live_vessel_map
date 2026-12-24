import { formatUtc, parseUtc } from '../../shared/time.js';

export const toUtc = (time) => `${formatUtc(Number(time))}Z`;

// Reads a time from a request, such as 2023-01-01T00:40:00Z. Seconds may be left out, and a time
// without a zone is UTC. Returns milliseconds, or null if it is not a real time.
export function readTime(text) {
  // In a web address a "+" arrives as a space, so " 05:30" at the end means "+05:30".
  const parts = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(:\d\d)?(?:\.\d+)?(?:Z|([-+ ])(\d\d):(\d\d))?$/.exec(text);
  if (!parts) return null;
  const [, date, minutes, seconds = ':00', sign, zoneHours = 0, zoneMinutes = 0] = parts;
  const time = parseUtc(`${date}T${minutes}${seconds}`);
  if (time === null || zoneHours > 14 || zoneMinutes > 59) return null;
  const ahead = (zoneHours * 60 + Number(zoneMinutes)) * 60_000;
  const utc = sign === '-' ? time + ahead : time - ahead;
  return parseUtc(formatUtc(utc)) === null ? null : utc; // A zone can move the year outside 0000 to 9999.
}
