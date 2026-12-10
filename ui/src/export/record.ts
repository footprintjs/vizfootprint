import type { ChartExportRecord } from './provenance.js';

export const recordKind = 'vizfootprint/chart-export';

function versionMap(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.values(value).every((version) => typeof version === 'string');
}

export function parseChartRecord(value: unknown): ChartExportRecord {
  const record = value as Partial<ChartExportRecord> | null;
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
