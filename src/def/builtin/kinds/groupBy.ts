import type { GroupByDecl } from '../analyses.js';
import type { KindFacts } from '../kind.js';

/** The mean and the count per group, in the answer itself. */
export const groupBy: KindFacts<GroupByDecl> = {
  builtin: 'groupBy',
  lands: 'table',
  takes: { required: { by: 'string', measure: 'string' }, optional: { name: 'string', id: 'string' } },
  reads: ({ by, measure }) => ({ own: [by, measure] }),
};
