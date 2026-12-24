import { readFile } from 'node:fs/promises';
import { COLUMNS } from '../../shared/ais.js';

export const HEADER = `${COLUMNS.join(',')}\r\n`;

export function row({ mmsi = '123456789', time = '2023-01-01T00:10:00', lat = '29.5', lon = '-95.0', speed = '1.0', name = 'TEST' } = {}) {
  return `${mmsi},${time},${lat},${lon},${speed},360.0,511.0,${name},,,31,0,20,8,,31,A\r\n`;
}

export const file = (text, name = 'test.csv') => ({ name, bytes: Buffer.from(text) });

export const dataUrl = (ending) => new URL(`../../data/houston_2023-01-01T00${ending}`, import.meta.url);
export const dataFile = (ending) => readFile(dataUrl(ending));

// A pool that does something once, in the middle of the reads: right after the first one.
export function interrupted(pool, doSomething) {
  return { connect: async () => {
    const client = await pool.connect();
    let reads = 0;
    const query = async (text, values) => {
      const result = await client.query(text, values);
      if (text.trim().startsWith('SELECT') && ++reads === 1) await doSomething();
      return result;
    };
    return { query, on: (...args) => client.on(...args), off: (...args) => client.off(...args), release: (err) => client.release(err) };
  } };
}
