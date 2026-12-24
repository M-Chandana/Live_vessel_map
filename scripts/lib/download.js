import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const STALL_LIMIT_MS = 60_000;

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function checkPart(bytes, source, where) {
  const expected = source.lastByte - source.firstByte + 1;
  if (bytes.length !== expected) {
    throw new Error(`${where} has ${bytes.length} bytes, but ${expected} were expected`);
  }
  const actual = sha256(bytes);
  if (actual !== source.sha256) {
    throw new Error(`${where} does not match the expected SHA-256.\n  expected ${source.sha256}\n  actual   ${actual}`);
  }
}

// Asks for one byte range and refuses anything else, so the full file is never downloaded.
export async function downloadPart(source, log = () => {}, stallLimitMs = STALL_LIMIT_MS) {
  const range = `${source.firstByte}-${source.lastByte}`;
  const expected = source.lastByte - source.firstByte + 1;
  const abort = new AbortController();
  const stalled = () => abort.abort(new Error(`No data arrived for ${stallLimitMs / 1000} seconds`));
  let timer = setTimeout(stalled, stallLimitMs);

  try {
    const res = await fetch(source.url, {
      headers: { Range: `bytes=${range}`, 'Accept-Encoding': 'identity' },
      signal: abort.signal,
    });
    if (res.status !== 206) {
      throw new Error(`The server replied ${res.status}, but 206 (partial content) was expected`);
    }
    const wanted = `bytes ${range}/${source.fullSizeBytes}`;
    const received = res.headers.get('content-range');
    if (received !== wanted) {
      throw new Error(`Content-Range is "${received}", but "${wanted}" was expected`);
    }

    const chunks = [];
    let size = 0;
    let nextReport = 10;
    for await (const chunk of res.body) {
      clearTimeout(timer);
      timer = setTimeout(stalled, stallLimitMs);
      chunks.push(chunk);
      size += chunk.length;
      if (size > expected) throw new Error(`The server sent more than the ${expected} bytes asked for`);
      const percent = Math.floor((size / expected) * 100);
      if (percent >= nextReport) {
        log(`  ${percent}% downloaded`);
        nextReport = percent - (percent % 10) + 10;
      }
    }
    const bytes = Buffer.concat(chunks);
    checkPart(bytes, source, 'The download');
    return bytes;
  } catch (err) {
    const reason = err.cause?.message ? `${err.message} (${err.cause.message})` : err.message;
    throw new Error(`Download failed: ${reason}\nSee "If the script cannot reach NOAA" in docs/DATA_PREPARATION.md.`, { cause: err });
  } finally {
    clearTimeout(timer);
    abort.abort(); // Closes the connection if we stopped early.
  }
}

// Uses the saved file if there is one. A saved file that fails the checks is reported, never replaced.
export async function loadPart(source, file, log = () => {}) {
  if (existsSync(file)) {
    const bytes = await readFile(file);
    checkPart(bytes, source, `The saved file ${file}`);
    log(`Using the saved file ${file}`);
    return bytes;
  }

  log('Downloading the first part of the NOAA file. This can take several minutes.');
  const bytes = await downloadPart(source, log);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(`${file}.partial`, bytes);
  await rename(`${file}.partial`, file);
  return bytes;
}
