import { crc32 as wireCrc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import { readViewExport } from '../../index.js';
import { pngFile } from './metadata.js';
import { pngChunks, textChunk } from './chunks.js';

import { image } from './png.coverage.helpers.js';
const record = { provenanceSource: 'host' as const, viewId: 'plot', revision: 'release', commit: 's1', sources: { données: '版-🟡' },
  resources: {}, exportedAt: '2026-12-10T00:00:00.000Z', warnings: ['Données <&>\n部分 🟡'] };
const payload = (entry: unknown) => textChunk(new TextEncoder().encode('vizfootprint/chart-export\0' + JSON.stringify(entry)));
const splice = (...chunks: Uint8Array[]) => Uint8Array.from([...image.subarray(0, -12), ...chunks.flatMap(c => [...c]), ...image.subarray(-12)]);

it('preserves pixels and prior text chunks and round-trips Unicode and scale on a sliced byte view', async () => {
  const original = splice(textChunk(new TextEncoder().encode('Comment\0other')));
  const file = pngFile(original.buffer, record, 1.5);
  expect(file.type).toBe('image/png');
  const contents = new Uint8Array(await file.arrayBuffer());
  const chunks = [...pngChunks(contents)];
  expect(chunks.map(c => c.type)).toEqual(['IHDR','IDAT','tEXt','tEXt','IEND']);
  const words = new DataView(contents.buffer);
  for (const { start, payload } of chunks) {
    const crcOffset = start + 8 + payload.length;
    expect(words.getUint32(crcOffset)).toBe(wireCrc32(contents.subarray(start + 4, crcOffset)));
  }
  expect(chunks[1]!.payload).toEqual([...pngChunks(image)][1]!.payload);
  expect([...chunks[3]!.payload].every(byte => byte < 127)).toBe(true);
  const held = new Uint8Array(contents.length + 8);
  held.set(contents, 3);
  expect(readViewExport(held.subarray(3, 3 + contents.length))).toEqual({ ...record, scale: 1.5 });
  expect(() => pngFile(contents.buffer, record, 2)).toThrow('already contains');
});

it('requires a single versioned chart record, a positive scale and valid provenance', () => {
  const entry = { version: 1, scale: 1, record };
  expect(() => readViewExport(image)).toThrow('Missing PNG chart');
  expect(() => readViewExport(splice(payload(entry), payload(entry)))).toThrow('Duplicate PNG chart');
  expect(() => readViewExport(splice(payload(null)))).toThrow('record version');
  expect(() => readViewExport(splice(payload({ ...entry, version: 2 })))).toThrow('record version');
  expect(() => readViewExport(splice(payload({ ...entry, scale: 0 })))).toThrow('scale');
  expect(() => readViewExport(splice(payload({ ...entry, record: {} })))).toThrow('Invalid chart export');
});

it('requires exactly one IHDR even when a second header has a valid checksum', async () => {
  const file = await pngFile(image.buffer, record, 1).arrayBuffer();
  const bytes = new Uint8Array(file);
  const header = bytes.slice(8, 33); // Four length bytes, IHDR, 13 payload bytes and its CRC.
  const duplicate = Uint8Array.from([...bytes.slice(0, 33), ...header, ...bytes.slice(33)]);
  expect(readViewExport(bytes)).toEqual({ ...record, scale: 1 });
  expect(() => readViewExport(duplicate)).toThrow('Duplicate PNG header');
});

it('refuses a broken signature, checksum, framing and trailing bytes', () => {
  expect(() => readViewExport(image.subarray(1))).toThrow('Expected a PNG');
  expect(() => readViewExport(image.subarray(0, 24))).toThrow('Incomplete PNG');
  expect(() => readViewExport(image.subarray(0, -12))).toThrow('Missing PNG ending');
  const changed = image.slice();
  changed[25] = changed[25]! ^ 1;
  expect(() => readViewExport(changed)).toThrow('checksum');
  const noHeader = Uint8Array.from([...image.subarray(0, 8), ...image.subarray(33)]);
  expect(() => readViewExport(noHeader)).toThrow('header');
  const noPixels = Uint8Array.from([...image.subarray(0, 33), ...image.subarray(-12)]);
  expect(() => readViewExport(noPixels)).toThrow('ending');
  const trailing = Uint8Array.from([...image, 1]);
  expect(() => readViewExport(trailing)).toThrow('ending');
});
