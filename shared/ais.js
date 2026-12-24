import { parseUtc } from './time.js';

export const COLUMNS = [
  'MMSI', 'BaseDateTime', 'LAT', 'LON', 'SOG', 'COG', 'Heading', 'VesselName', 'IMO',
  'CallSign', 'VesselType', 'Status', 'Length', 'Width', 'Draft', 'Cargo', 'TransceiverClass',
];

// Codes that mean "the ship did not say". They must never be shown as real values.
export const NOT_AVAILABLE = { SOG: '102.3', COG: '360.0', Heading: '511.0' };

export const NUMBER = /^-?\d+(\.\d+)?$/;

// Says why a row cannot be used, or returns null if it can.
export function findProblem(fields, header, column) {
  if (fields.length !== header.length) return 'wrong number of columns';
  if (parseUtc(fields[column.BaseDateTime]) === null) return 'unreadable time';
  const latitude = fields[column.LAT];
  const longitude = fields[column.LON];
  if (!NUMBER.test(latitude) || !NUMBER.test(longitude)) return 'unreadable position';
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return 'position outside the globe';
  return null;
}
