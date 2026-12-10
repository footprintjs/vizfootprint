/** PNG chunks carry a big-endian length and CRC-32 over their type and payload. */
const signature = [137, 80, 78, 71, 13, 10, 26, 10];
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let crc = index;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  return crc;
});

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function textChunk(payload: Uint8Array) {
  const chunk = new Uint8Array(12 + payload.length);
  const words = new DataView(chunk.buffer);
  words.setUint32(0, payload.length);
  chunk.set([116, 69, 88, 116], 4); // tEXt
  chunk.set(payload, 8);
  words.setUint32(chunk.length - 4, crc32(chunk.subarray(4, -4)));
  return chunk;
}

/** Check framing and checksums without decoding the pixel stream. Honor the supplied byte view. */
export function* pngChunks(bytes: Uint8Array) {
  if (!signature.every((byte, index) => bytes[index] === byte)) throw new Error('Expected a PNG file.');
  const words = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pixels = false;
  for (let start = 8; start + 12 <= bytes.length;) {
    const length = words.getUint32(start);
    const end = start + length + 12;
    if (end > bytes.length) throw new Error('Incomplete PNG chunk.');
    const type = String.fromCharCode(...bytes.subarray(start + 4, start + 8));
    const crc = crc32(bytes.subarray(start + 4, end - 4));
    if (crc !== words.getUint32(end - 4)) throw new Error('Invalid PNG checksum.');
    if (start === 8 && (type !== 'IHDR' || length !== 13)) throw new Error('Invalid PNG header.');
    if (type === 'IHDR' && start !== 8) throw new Error('Duplicate PNG header.');
    if (type === 'IDAT') pixels = true;
    if (type === 'IEND' && (!pixels || length !== 0 || end !== bytes.length)) throw new Error('Invalid PNG ending.');
    yield { type, start, payload: bytes.subarray(start + 8, end - 4) };
    if (type === 'IEND') return;
    start = end;
  }
  throw new Error('Missing PNG ending.');
}
