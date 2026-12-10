import { expect, it } from 'vitest';
import { readChartCsv, readViewExport } from '../../index.js';
import { chartCsv, csvPrefix } from './file.js';
import { scatterRows } from '../../contract/scatterRows.js';
import { EXPORT_ROW_CEILING } from 'vizfootprint/session';

const record = { provenanceSource: 'host' as const, viewId: 'plot', revision: 'r1', commit: 's1',
  sources: { samples: 'edition-A' }, resources: {}, warnings: ['Bounds\nunknown'], exportedAt: '2026-12-10T00:00:00Z' };
const file = chartCsv({ columns: ['first', 'second'], coordinates: [] }, 'samples', record);

it('keeps a multiline warning in a single metadata line and recovers the unchanged CSV body', () => {
  expect(file.split('\n')).toHaveLength(3);
  expect(readChartCsv(file)).toMatchObject({ record, table: 'samples', body: 'first,second' });
  expect(readViewExport(file)).toMatchObject(record);
});

it.each([file.replace(csvPrefix + '1',csvPrefix + '2'),file.slice(0,file.lastIndexOf('\n')),file.slice(0,file.lastIndexOf('\n') + 1),
  file.replace('"table":"samples"','"table":23'),file.replace('"table":"samples"','"table":"toString"'),
  file.replace('"samples":"edition-A"','"samples":""'),file.replace('"provenanceSource":"host"','"provenanceSource":"guess"')])(
  'refuses an unknown header, absent body or invalid source attribution', invalid => {
    expect(() => readChartCsv(invalid)).toThrow();
  });

it('withholds the whole projection above the existing row ceiling', () => {
  expect(scatterRows(Array(EXPORT_ROW_CEILING + 1), ['x','y'], true)).toBeUndefined();
});
