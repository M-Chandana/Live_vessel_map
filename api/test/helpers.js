import { COLUMNS } from '../../shared/ais.js';

export const HEADER = `${COLUMNS.join(',')}\r\n`;

export function row({ mmsi = '123456789', time = '2023-01-01T00:10:00', lat = '29.5', lon = '-95.0', speed = '1.0', name = 'TEST' } = {}) {
  return `${mmsi},${time},${lat},${lon},${speed},360.0,511.0,${name},,,31,0,20,8,,31,A\r\n`;
}

export const file = (text, name = 'test.csv') => ({ name, bytes: Buffer.from(text) });
