import type { CorrelationDecl } from '../analyses.js';
import type { KindFacts } from '../kind.js';

/** How far two columns go together, as one number and its test. */
export const correlation: KindFacts<CorrelationDecl> = {
  builtin: 'correlation',
  lands: 'scalar',
  tests: true,
  takes: { required: { x: 'string', y: 'string' }, optional: { id: 'string', branchId: 'string' } },
  reads: ({ x, y }) => ({ own: [x, y] }),
};
