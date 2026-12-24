import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { COLUMNS } from '../../shared/ais.js';
import { sha256 } from '../lib/download.js';

export const HEADER = `${COLUMNS.join(',')}\r\n`;

export function row({ mmsi = '123456789', time = '2023-01-01T00:10:00', lat = '29.50000', lon = '-95.00000', name = 'TEST', speed = '1.0' } = {}) {
  return `${mmsi},${time},${lat},${lon},${speed},90.0,511.0,${name},,,31,0,20,8,,31,A\r\n`;
}

// Builds the start of a ZIP file like NOAA's. The extra field moves the data away from byte 48.
export function buildZip(csv, { extra = Buffer.alloc(0), method = 8, flags = 0 } = {}) {
  const name = Buffer.from('AIS_TEST.csv');
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(flags, 6);
  header.writeUInt16LE(method, 8);
  header.writeUInt16LE(name.length, 26);
  header.writeUInt16LE(extra.length, 28);
  return Buffer.concat([header, name, extra, deflateRawSync(Buffer.from(csv, 'latin1'))]);
}

// A CSV large enough that its ZIP can be cut in the middle and still contain many rows.
export function manyRows(count) {
  return Array.from({ length: count }, (_, i) => {
    const n = (i * 7919) % count; // Mixes the order, always in the same way.
    const minute = String(n % 60).padStart(2, '0');
    const hour = n % 3 === 0 ? '01' : '00';
    return row({ mmsi: String(100000000 + (n % 97)), time: `2023-01-01T${hour}:${minute}:0${n % 10}`, lat: (29 + (n % 100) / 100).toFixed(5) });
  }).join('');
}

export async function tempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), 'vessel-map-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

// Starts a small server that acts like NOAA's, and returns the matching source settings.
// "change" lets a test make the server misbehave.
export async function fakeNoaa(t, zip, partSize, change = {}) {
  const requests = [];
  const part = zip.subarray(0, partSize);
  const server = createServer((req, res) => {
    requests.push(req.headers.range);
    const reply = {
      status: 206,
      contentRange: `bytes 0-${partSize - 1}/${zip.length}`,
      body: part,
      ...change,
    };
    res.writeHead(reply.status, reply.contentRange ? { 'Content-Range': reply.contentRange } : {});
    res.write(reply.body);
    if (!reply.leaveOpen) res.end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return {
    requests,
    source: {
      url: `http://127.0.0.1:${server.address().port}/test.zip`,
      firstByte: 0,
      lastByte: partSize - 1,
      fullSizeBytes: zip.length,
      sha256: sha256(part),
    },
  };
}
