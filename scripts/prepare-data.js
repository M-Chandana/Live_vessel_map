// Creates the one-hour demo file from the NOAA source. Run: npm run data:prepare
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CLIP, createClip, MEASURED, MEASURED_SOURCE, SOURCE } from './lib/config.js';
import { prepareData } from './lib/prepare.js';

const fromRoot = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

try {
  const { values } = parseArgs({
    options: {
      raw: { type: 'string', default: fromRoot('data/raw/AIS_2023_01_01.first-40MB.bin') },
      start: { type: 'string', default: CLIP.startUtc },
      out: { type: 'string' },
    },
  });

  const clip = createClip(values.start);
  const isDemoHour = clip.startUtc === CLIP.startUtc;
  // Other hours go to a folder that Git ignores.
  const outDir = values.out ?? fromRoot(isDemoHour ? 'data' : 'data/other');

  const { manifest, comparison } = await prepareData({
    source: SOURCE, clip, measured: isDemoHour ? MEASURED : MEASURED_SOURCE, rawFile: values.raw, outDir, log: console.log,
  });

  console.log('\nCompared with the measured values in docs/DATA_PREPARATION.md:');
  console.table(comparison);
  console.log(`Saved ${manifest.counts.kept} records from ${manifest.counts.vessels} vessels in ${outDir}`);
  if (!isDemoHour) console.log('Later hours may be incomplete, because only the first 40 MB of the source is read.');
} catch (err) {
  console.error(`\nData preparation stopped: ${err.message}`);
  process.exitCode = 1;
}
