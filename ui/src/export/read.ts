import type { ChartExportRecord } from './provenance.js';
import { SVG } from './staticSvg.js';

export const recordKind = 'vizfootprint/chart-export';

function versionMap(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.values(value).every((version) => typeof version === 'string');
}

/** Read a standalone exported file in a browser, without mounting any drawing or loading its resources. */
export function readViewExport(svg: string): ChartExportRecord {
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const records = [...root.children].filter((node) => node.namespaceURI === SVG
    && node.localName === 'metadata' && node.getAttribute('data-format') === recordKind);
  if (root.namespaceURI !== SVG || root.localName !== 'svg' || records.length !== 1) {
    throw new Error('Expected one chart export record in the SVG.');
  }
  if (records[0]!.getAttribute('data-version') !== '1') throw new Error('Unknown chart export record version.');
  const record = JSON.parse(records[0]!.textContent!) as Partial<ChartExportRecord> | null;
  if (!record || record.provenanceSource !== 'host' || typeof record.viewId !== 'string' || !record.viewId
    || typeof record.revision !== 'string' || !record.revision
    || !(typeof record.commit === 'string' || record.commit === null)
    || !versionMap(record.sources) || !versionMap(record.resources)
    || typeof record.exportedAt !== 'string' || !Number.isFinite(Date.parse(record.exportedAt))
    || !Array.isArray(record.warnings) || !record.warnings.every((s) => typeof s === 'string')) {
    throw new Error('Invalid chart export record.');
  }
  return record as ChartExportRecord;
}
