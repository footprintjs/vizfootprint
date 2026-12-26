import { readsOf } from '../../../derive/reads.js';
import { relationFollowed } from '../../../derive/rollup/relation.js';
import { absenceOf } from '../context.js';
import type { KindFacts } from '../kind.js';
import { tiesFor } from '../ties.js';
import type { RollupDecl } from '../transforms.js';
import { measured, withStates } from './shared.js';

/** Measures over the rows that point here, each a column. */
export const rollup: KindFacts<RollupDecl> = {
  builtin: 'rollup',
  lands: 'columns',
  takes: {
    // No `joins` option, for `bringOver`'s reason: `by` picks among the declared relations and
    // makes none. The trees are checked for SHAPE
    // here and judged against the columns of `from` at the session's door.
    required: { table: 'string', from: 'string', measures: 'measures' },
    optional: { by: 'string', where: 'node', ops: 'whole', id: 'string' },
  },
  reads(record, context) {
    const tie = relationFollowed(record.by, tiesFor(record, context.relations));
    const counted = readsOf(record.where, record.measures.reduce<string[]>((into, measure) => readsOf(measure.expr, into), tie === undefined ? [] : [tie.column]));
    return { own: tie === undefined ? [] : [tie.key], beside: { table: record.from, columns: withStates(counted, absenceOf(context, record.from)) } };
  },
  names: ({ measures }) => ({ columns: measured(measures), all: true }),
  /** The relation it follows, where it did not say and only one points at its table. */
  settled(record, context) {
    const { by = relationFollowed(undefined, tiesFor(record, context.relations))?.column, ...said } = record;
    return by === undefined ? record : { ...said, by };
  },
};
