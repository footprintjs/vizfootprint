import { tabularText } from 'vizfootprint/session';
import type { DrawnRows } from '../../contract/drawnRows.js';
import type { ChartExportRecord } from '../provenance.js';
import { parseChartRecord, recordKind } from '../record.js';

export const csvPrefix = '# ' + recordKind + ' csv ';
const signature = csvPrefix + '1\n# ';

/** After two comment lines, all records (including the displayed column names) are ordinary CSV. */
export function chartCsv(rows: DrawnRows, table: string, record: ChartExportRecord): string {
  const metadata = JSON.stringify({ ...record, table });
  const header = tabularText(rows.columns, [], 'csv');
  const body = rows.coordinates.map(([x, y]) => x + ',' + y);
  return signature + metadata + '\n' + [header, ...body].join('\n');
}

export function readChartCsv(file: string) {
  if (!file.startsWith(signature)) throw new Error('Unknown chart CSV header or version.');
  const end = file.indexOf('\n', signature.length);
  if (end < 0 || end === file.length - 1) throw new Error('Missing chart CSV body.');
  const data = JSON.parse(file.slice(signature.length, end));
  const record = parseChartRecord(data);
  if (typeof data.table !== 'string' || !Object.hasOwn(record.sources, data.table) || !record.sources[data.table]) {
    throw new Error('Invalid chart CSV source table.');
  }
  return { record, table: data.table as string, body: file.slice(end + 1) };
}
