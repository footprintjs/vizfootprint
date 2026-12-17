import { expect, it } from 'vitest';
import { mintedColumnNames, mintedTables } from '../builtinAnalyses.js';

it('declared aggregate columns keep group keys before measures without executing an analysis', () => {
  const tables = mintedTables({
    analyses: {
      summarize: {
        builtin: 'aggregate', table: 'sales', name: 'totals', ops: 1, groupBy: ['region'],
        measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'amount' }] } }],
      },
    },
  });
  expect(mintedColumnNames(tables.get('totals')!)).toEqual(['region', 'total']);
});
