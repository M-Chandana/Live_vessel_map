import { constants, inflateRawSync } from 'node:zlib';

const LOCAL_HEADER_SIZE = 30;
const LOCAL_HEADER_MARK = 0x04034b50; // "PK\3\4"
const DEFLATE = 8;
const ENCRYPTED = 0x1;
const MAX_OUTPUT_BYTES = 256 * 1024 * 1024; // Protects memory if the input is not what we expect.

// Reads the small header in front of the first file in a ZIP and works out where its data starts.
export function readLocalHeader(bytes) {
  if (bytes.length < LOCAL_HEADER_SIZE || bytes.readUInt32LE(0) !== LOCAL_HEADER_MARK) {
    throw new Error('This is not the start of a ZIP file');
  }
  const flags = bytes.readUInt16LE(6);
  const method = bytes.readUInt16LE(8);
  if (flags & ENCRYPTED) throw new Error('The ZIP file is encrypted');
  if (method !== DEFLATE) throw new Error(`ZIP compression method ${method} is not supported, only ${DEFLATE} (DEFLATE)`);

  const nameLength = bytes.readUInt16LE(26);
  const extraLength = bytes.readUInt16LE(28);
  const dataOffset = LOCAL_HEADER_SIZE + nameLength + extraLength;
  if (bytes.length <= dataOffset) throw new Error('The ZIP file ends before its data starts');

  return {
    fileName: bytes.toString('utf8', LOCAL_HEADER_SIZE, LOCAL_HEADER_SIZE + nameLength),
    dataOffset,
  };
}

// Our ZIP is cut off on purpose. Z_SYNC_FLUSH makes Node return everything it could
// decompress instead of failing because the end is missing. It does not notice every kind of
// damage, so the SHA-256 must be checked first.
export function extractCutOffZip(bytes) {
  const header = readLocalHeader(bytes);
  let data;
  try {
    data = inflateRawSync(bytes.subarray(header.dataOffset), {
      finishFlush: constants.Z_SYNC_FLUSH,
      maxOutputLength: MAX_OUTPUT_BYTES,
    });
  } catch (err) {
    throw new Error(`The compressed data could not be read: ${err.message}`, { cause: err });
  }
  if (data.length === 0) throw new Error('The compressed data is too short to contain anything');
  return { ...header, data };
}
