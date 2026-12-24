import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { clipCsv } from './clip.js';
import { loadPart, sha256 } from './download.js';
import { extractCutOffZip } from './zip.js';

// latin1 gives one character per byte, so text written back is byte-for-byte the original.
const ENCODING = 'latin1';

export async function prepareData({ source, clip, measured, rawFile, outDir, log = () => {} }) {
  const part = await loadPart(source, rawFile, log);
  log('Download checks passed: size and SHA-256');

  const { fileName, dataOffset, data } = extractCutOffZip(part);
  log(`Opened ${fileName}: ${data.length} bytes of text`);

  const result = clipCsv(data.toString(ENCODING), clip);
  const csv = Buffer.from(result.csv, ENCODING);

  const manifest = {
    source: {
      url: source.url,
      byteRange: `${source.firstByte}-${source.lastByte}`,
      partSizeBytes: part.length,
      partSha256: sha256(part),
      fullSizeBytes: source.fullSizeBytes,
      whenFirstChecked: { etag: source.etag, lastModified: source.lastModified },
      credit: 'NOAA Office for Coastal Management. (2023). AIS Data for 2023. Marine Cadastre. https://marinecadastre.gov.',
    },
    extraction: { fileName, dataOffset, decompressedBytes: data.length, cutOffText: result.cutOffText },
    filter: {
      latitude: { ...clip.latitude, endsIncluded: true },
      longitude: { ...clip.longitude, endsIncluded: true },
      time: { startUtc: `${clip.startUtc}Z`, startIncluded: true, endUtc: `${clip.endUtc}Z`, endIncluded: false },
    },
    counts: result.counts,
    output: {
      file: `${clip.name}.csv`,
      sizeBytes: csv.length,
      sha256: sha256(csv),
      firstTimeUtc: `${result.firstTime}Z`,
      lastTimeUtc: `${result.lastTime}Z`,
    },
  };

  // Compare before saving, so a wrong result never replaces a good file.
  const comparison = measured ? compare(manifest, measured) : [];
  const different = comparison.filter((row) => !row.same);
  if (different.length > 0) {
    const lines = different.map((row) => `  ${row.name}: expected ${row.expected}, got ${row.actual}`);
    throw new Error(`The result differs from the measured values. Nothing was saved.\n${lines.join('\n')}`);
  }

  await mkdir(outDir, { recursive: true });
  await save(join(outDir, `${clip.name}.csv`), csv);
  await save(join(outDir, `${clip.name}.rejects.jsonl`), result.rejects.map((r) => `${JSON.stringify(r)}\n`).join(''));
  await save(join(outDir, `${clip.name}.manifest.json`), `${JSON.stringify(manifest, null, 2)}\n`);
  return { manifest, comparison };
}

function compare({ extraction, counts }, measured) {
  const hours = Object.entries(counts.recordsByHour).map(([hour, count]) => [Number(hour.slice(11)), count]);
  const inHour = (wanted) => hours.filter(([hour]) => hour === wanted).reduce((total, [, n]) => total + n, 0);
  const actual = {
    dataOffset: extraction.dataOffset,
    decompressedBytes: extraction.decompressedBytes,
    cutOffText: extraction.cutOffText,
    recordsRead: counts.recordsRead,
    kept: counts.kept,
    setAside: counts.setAside.total,
    vessels: counts.vessels,
    exactRepeatsInKept: counts.exactRepeatsInKept,
    oddMmsi: counts.oddMmsi,
    oddMmsiInKept: counts.oddMmsiInKept,
    recordsInHour00: inHour(0),
    recordsInHour01: inHour(1),
    recordsInHour02: inHour(2),
    recordsInHour03: inHour(3),
    recordsFrom06: hours.filter(([hour]) => hour >= 6).reduce((total, [, n]) => total + n, 0),
  };
  return Object.entries(measured).map(([name, expected]) => ({
    name, expected, actual: actual[name], same: actual[name] === expected,
  }));
}

// Writes beside the target and then renames, so a crash cannot leave half a file.
async function save(file, content) {
  await writeFile(`${file}.partial`, content);
  await rename(`${file}.partial`, file);
}
