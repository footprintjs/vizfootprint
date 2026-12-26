import { readsOfAggregate } from '../../../derive/reads.js';
import { absenceRead } from '../context.js';
import type { KindFacts } from '../kind.js';
import type { AggregateDecl } from '../transforms.js';
import { withStates } from './shared.js';

/** Rows grouped and measured, as a table of their own. */
export const aggregate: KindFacts<AggregateDecl> = {
  builtin: 'aggregate',
  lands: 'table',
  takes: {
    // The derive record's twin, and it names no absence and no relation for the
    // same reason: both are the def's to state. The measures and the filter are
    // checked for SHAPE here and judged against the parent's columns at the
    // session's door, where the columns are known.
    required: { name: 'string', ops: 'whole', groupBy: 'groupBy', measures: 'measures' },
    optional: { table: 'string', where: 'node', id: 'string' },
  },
  reads: (record, context) => ({ own: withStates(readsOfAggregate(record).reads, absenceRead(record, context)) }),
  cuts: (record) => record,
  keepsAbsence: true,
};
