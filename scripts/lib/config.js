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

export const COLUMNS = [
  'MMSI', 'BaseDateTime', 'LAT', 'LON', 'SOG', 'COG', 'Heading', 'VesselName', 'IMO',
  'CallSign', 'VesselType', 'Status', 'Length', 'Width', 'Draft', 'Cargo', 'TransceiverClass',
];

export const CLIP = {
  name: 'houston_2023-01-01T00',
  // Both ends included.
  latitude: { min: 29.2, max: 29.9 },
  longitude: { min: -95.3, max: -94.5 },
  // Start included, end not included.
  startUtc: '2023-01-01T00:00:00',
  endUtc: '2023-01-01T01:00:00',
};

// Counted separately, before this script existed. The source bytes are fixed by their SHA-256,
// so any difference means the script is wrong. Do not edit these to make a run pass.
export const MEASURED = {
  dataOffset: 48,
  decompressedBytes: 109_168_284,
  cutOffText: '366978690',
  recordsRead: 1_013_010,
  kept: 21_896,
  setAside: 0,
  vessels: 672,
  exactRepeatsInKept: 0,
  oddMmsi: 1_005,
  oddMmsiInKept: 0,
  recordsInHour00: 353_258,
  recordsInHour01: 304_796,
  recordsInHour02: 299_133,
  recordsInHour03: 55_500,
  recordsFrom06: 323,
};
