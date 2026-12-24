// Creates the one-hour demo file from the NOAA source. Run: npm run data:prepare
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CLIP, MEASURED, SOURCE } from './lib/config.js';
import { prepareData } from './lib/prepare.js';

const fromRoot = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

try {
  const { values } = parseArgs({
    options: {
      raw: { type: 'string', default: fromRoot('data/raw/AIS_2023_01_01.first-40MB.bin') },
      out: { type: 'string', default: fromRoot('data') },
    },
  });

  const { manifest, comparison } = await prepareData({
    source: SOURCE, clip: CLIP, measured: MEASURED, rawFile: values.raw, outDir: values.out, log: console.log,
  });

  console.log('\nCompared with the measured values in docs/DATA_PREPARATION.md:');
  console.table(comparison);
  console.log(`Saved ${manifest.counts.kept} records from ${manifest.counts.vessels} vessels in ${values.out}`);
} catch (err) {
  console.error(`\nData preparation stopped: ${err.message}`);
  process.exitCode = 1;
}
