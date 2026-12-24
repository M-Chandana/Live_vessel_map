import { formatUtc, parseUtc } from '../../shared/time.js';

// The exact NOAA file this project is built on. See docs/DATA_PREPARATION.md.
export const SOURCE = {
  url: 'https://coast.noaa.gov/htdata/CMSP/AISDataHandler/2023/AIS_2023_01_01.zip',
  firstByte: 0,
  lastByte: 40_000_000, // Included, so 40,000,001 bytes.
  fullSizeBytes: 319_037_508,
  sha256: '51c34e8562fb80a9e3381c176f03fb2f35e21d6540b18927187e2f8a4d1205da',
  // Noted when the file was first checked. For information only: the SHA-256 is what is enforced.
  etag: '"13042044-5fcec051b7ff8"',
  lastModified: 'Tue, 30 May 2023 16:51:51 GMT',
};

// The Houston and Galveston area for one hour, starting at any UTC time.
export function createClip(startUtc) {
  const start = parseUtc(startUtc);
  if (start === null) throw new Error(`The start must look like 2023-01-01T00:00:00 (UTC), but it is "${startUtc}"`);
  const minutesAndSeconds = startUtc.slice(14).replace(':', '');
  return {
    name: `houston_${startUtc.slice(0, 13)}${minutesAndSeconds === '0000' ? '' : minutesAndSeconds}`,
    // Both ends included.
    latitude: { min: 29.2, max: 29.9 },
    longitude: { min: -95.3, max: -94.5 },
    // Start included, end not included.
    startUtc,
    endUtc: formatUtc(start + 3_600_000),
  };
}

// The demo hour.
export const CLIP = createClip('2023-01-01T00:00:00');

// Counted separately, before this script existed. The source bytes are fixed by their SHA-256,
// so any difference means the script is wrong. Do not edit these to make a run pass.
export const MEASURED_SOURCE = {
  dataOffset: 48,
  decompressedBytes: 109_168_284,
  cutOffText: '366978690',
  recordsRead: 1_013_010,
  setAside: 0,
  oddMmsi: 1_005,
  recordsInHour00: 353_258,
  recordsInHour01: 304_796,
  recordsInHour02: 299_133,
  recordsInHour03: 55_500,
  recordsFrom06: 323,
};

// The same, plus the values that belong to the demo hour.
export const MEASURED = {
  ...MEASURED_SOURCE,
  kept: 21_896,
  vessels: 672,
  exactRepeatsInKept: 0,
  oddMmsiInKept: 0,
};
