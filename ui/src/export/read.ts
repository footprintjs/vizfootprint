import { csvPrefix, readChartCsv } from './csv/file.js';
import type { ChartExportRecord } from './provenance.js';
import { parseChartRecord, recordKind } from './record.js';
import { readPngRecord, type ChartPngRecord } from './png/metadata.js';
import { SVG } from './staticSvg.js';

export function svgRecord(root: Element): ChartExportRecord {
  const records = [...root.children].filter((node) => node.namespaceURI === SVG
    && node.localName === 'metadata' && node.getAttribute('data-format') === recordKind);
  if (root.namespaceURI !== SVG || root.localName !== 'svg' || records.length !== 1) {
    throw new Error('Expected one chart export record in the SVG.');
  }
  if (records[0]!.getAttribute('data-version') !== '1') throw new Error('Unknown chart export record version.');
  return parseChartRecord(JSON.parse(records[0]!.textContent!));
}

/** Read the saved provenance without mounting a chart or decoding image pixels. */
export function readViewExport(bytes: Uint8Array): ChartPngRecord;
export function readViewExport(svg: string): ChartExportRecord;
export function readViewExport(file: string | Uint8Array): ChartExportRecord {
  if (typeof file === 'string' && file.startsWith(csvPrefix)) return readChartCsv(file).record;
  return typeof file === 'string'
    ? svgRecord(new DOMParser().parseFromString(file, 'image/svg+xml').documentElement)
    : readPngRecord(file);
}
