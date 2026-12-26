import { CLUSTER_COLUMN } from '../../../analysis/landedNames.js';
import type { ClusteringDecl } from '../analyses.js';
import type { KindFacts } from '../kind.js';
import { onItsTable } from './shared.js';

/** Bins of one column, cut at its quantiles. */
export const clustering: KindFacts<ClusteringDecl> = {
  builtin: 'clustering',
  lands: 'columns',
  takes: { required: { column: 'string', k: 'whole' }, optional: { table: 'string', outColumn: 'string', id: 'string' } },
  reads: ({ column }) => ({ own: [column] }),
  names: ({ outColumn }) => (outColumn === undefined ? { columns: [], all: false } : { columns: [outColumn], all: true }),
  columns: ({ outColumn = CLUSTER_COLUMN }) => [outColumn],
  settled: onItsTable,
};
