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
const BUILT_IN: { readonly [K in BuiltinAnalysisName]: KindFacts<Extract<BuiltinAnalysisDecl, { readonly builtin: K }>> } = {
  groupBy, correlation, regression, clustering, formula, layout, bringOver, derive, aggregate, rank, keyedColumn, rollup,
};
const BY_NAME: ReadonlyMap<string, KindFacts> = new Map(Object.entries(BUILT_IN));

/** A kind that this version does not know, as a log of a later one may name it: it has nothing to say. */
const UNKNOWN = { reads: () => ({ own: [] }) } as Partial<KindFacts> as KindFacts;

/** The kind of a name, or `undefined` where there is none. */
export const kindNamed = (name: string): KindFacts | undefined => BY_NAME.get(name);

/** The kind of a record. One read as JSON may be of a kind that nobody here knows. */
export const kindOf = ({ builtin }: { readonly builtin: string }): KindFacts => BY_NAME.get(builtin) ?? UNKNOWN;
