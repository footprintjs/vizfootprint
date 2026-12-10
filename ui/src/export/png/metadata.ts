import { parseChartRecord, recordKind } from '../record.js';
import type { ChartExportRecord } from '../provenance.js';
import { pngChunks, textChunk } from './chunks.js';

export interface ChartPngRecord extends ChartExportRecord { readonly scale: number }

const prefix = new TextEncoder().encode(recordKind + '\0');

export function pngScale(scale: number) {
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('PNG scale must be positive and finite.');
  return scale;
}

function chartText(bytes: Uint8Array) {
  let encoded: Uint8Array | undefined;
  let end = 0;
  for (const chunk of pngChunks(bytes)) {
    if (chunk.type === 'IEND') end = chunk.start;
    if (chunk.type === 'tEXt' && prefix.every((byte, index) => chunk.payload[index] === byte)) {
      if (encoded) throw new Error('Duplicate PNG chart record.');
      encoded = chunk.payload.subarray(prefix.length);
    }
  }
  return { encoded, end };
}

export function pngFile(buffer: ArrayBuffer, record: ChartExportRecord, scale: number): Blob {
  const { encoded, end } = chartText(new Uint8Array(buffer));
  if (encoded) throw new Error('PNG already contains a chart record.');
  // Printable ASCII JSON is valid Latin-1 tEXt. Escape UTF-16 units, including both halves of a pair.
  const json = JSON.stringify({ version: 1, scale, record }).replace(/[^ -~]/g,
    unit => '\\u' + unit.charCodeAt(0).toString(16).padStart(4, '0'));
  const chunk = textChunk(new TextEncoder().encode(recordKind + '\0' + json));
  return new Blob([buffer.slice(0, end), chunk, buffer.slice(end)], { type: 'image/png' });
}

export function readPngRecord(bytes: Uint8Array): ChartPngRecord {
  const { encoded } = chartText(bytes);
  if (!encoded) throw new Error('Missing PNG chart record.');
  const entry = JSON.parse(new TextDecoder('latin1').decode(encoded));
  if (entry?.version !== 1) throw new Error('Unknown PNG chart record version.');
  return { ...parseChartRecord(entry.record), scale: pngScale(entry.scale) };
}
