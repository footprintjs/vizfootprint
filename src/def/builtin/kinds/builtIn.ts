import type { KindFacts } from '../kind.js';
import type { BuiltinAnalysisDecl, BuiltinAnalysisName } from '../names.js';
import { aggregate } from './aggregate.js';
import { bringOver } from './bringOver.js';
import { clustering } from './clustering.js';
import { correlation } from './correlation.js';
import { derive } from './derive.js';
import { formula } from './formula.js';
import { groupBy } from './groupBy.js';
import { keyedColumn } from './keyedColumn.js';
import { layout } from './layout.js';
import { rank } from './rank.js';
import { regression } from './regression.js';
import { rollup } from './rollup.js';

/** Each name with the kind of that name: a name without one does not compile, and neither does one with another's. */
export const BUILT_IN: { readonly [K in BuiltinAnalysisName]: KindFacts<Extract<BuiltinAnalysisDecl, { readonly builtin: K }>> } = {
  groupBy, correlation, regression, clustering, formula, layout, bringOver, derive, aggregate, rank, keyedColumn, rollup,
};
