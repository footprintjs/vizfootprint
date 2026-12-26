import type { RegressionDecl } from '../analyses.js';
import type { KindFacts } from '../kind.js';

/** A straight line through two columns. */
export const regression: KindFacts<RegressionDecl> = {
  builtin: 'regression',
  lands: 'geometry',
  takes: { required: { x: 'string', y: 'string' }, optional: { layer: 'string', minPoints: 'count', id: 'string' } },
  reads: ({ x, y }) => ({ own: [x, y] }),
};
