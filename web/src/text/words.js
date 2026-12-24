// The words the website uses for vessels.

export const NOT_KNOWN = 'not known';

export const nameText = (name) => name || 'Name not known';

export const STATUS_TEXT = { current: 'Current', outOfDate: 'Out of date', notShown: 'Not shown' };

const REASON_TEXT = { notHeardYet: 'not heard yet', clockNotTrusted: 'clock not trusted' };
const REASON_DETAILS = {
  notHeardYet: 'This vessel has not sent a report yet at this time.',
  clockNotTrusted: 'The times this vessel reports do not fit the rest of the data, so it is kept off the map.',
};

export const reasonText = (reason) => REASON_TEXT[reason] ?? 'no position';
export const reasonDetails = (reason) => REASON_DETAILS[reason] ?? 'There is no position for this vessel.';

// Whole minutes, for the list and the map.
export function ageText(seconds) {
  if (seconds < 60) return 'under 1 min';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

// To the second, for the details of one vessel.
export function exactAgeText(seconds) {
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
  return ageText(seconds);
}

export const speedText = (speed) => (speed === null ? NOT_KNOWN : `${speed} knots`);
export const degreesText = (degrees) => (degrees === null ? NOT_KNOWN : `${Math.round(degrees)}°`);
export const countText = (count) => (count === null ? 'unknown' : count.toLocaleString('en-GB'));

// AIS type codes: the tens digit is the group, except between 30 and 59.
const TYPES = { 30: 'Fishing', 31: 'Towing', 32: 'Towing', 33: 'Dredging', 36: 'Sailing', 37: 'Pleasure craft',
  50: 'Pilot', 51: 'Search and rescue', 52: 'Tug', 53: 'Port tender', 55: 'Law enforcement' };
const TYPE_GROUPS = { 4: 'High-speed craft', 6: 'Passenger', 7: 'Cargo', 8: 'Tanker' };

export function vesselTypeText(type) {
  if (type === null || Number(type) === 0) return NOT_KNOWN;
  return TYPES[type] ?? TYPE_GROUPS[Math.floor(Number(type) / 10)] ?? `Other (code ${type})`;
}

const MOVING_KNOTS = 0.5; // A moored ship drifts a little and its course then means nothing.

// The way a vessel is going in degrees, or null if it is not moving or did not say.
export function directionOf({ speed, course, heading }) {
  if (speed === null || speed < MOVING_KNOTS) return null;
  return course ?? heading;
}
