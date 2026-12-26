/**
 * THE TWELVE CALCULATIONS OF THE LIBRARY, each as the object that a page hands to `{ analyses: […] }`. What a record of one says is in
 * `../def/builtin/kinds/`, one file each, and how it is made is in `../def/builtin/factory.ts`. Here the two halves meet, as they do in
 * a kind that a page writes itself (`../def/builtin/brought/README.md`). Making one does not load the engine: its first run does.
 */
import { MAKERS } from '../def/builtin/factory.js';
import { BUILT_IN } from '../def/builtin/kinds/builtIn.js';
import type {
  AggregateDecl, BringOverDecl, BuiltinAnalysisDecl, BuiltinAnalysisName, CalculationKind, ClusteringDecl, CorrelationDecl, DeriveDecl, FormulaDecl, GroupByDecl,
  KeyedColumnDecl, LayoutDecl, RankDecl, RegressionDecl, RollupDecl,
} from '../def/builtinAnalyses.js';

type RecordOf<K extends BuiltinAnalysisName> = Extract<BuiltinAnalysisDecl, { readonly builtin: K }>;
const both = <K extends BuiltinAnalysisName>(name: K) => ({ ...BUILT_IN[name], make: MAKERS[name] }) as unknown as CalculationKind<RecordOf<K>>;

/** Rows grouped and measured, as a table of their own. */
export const aggregate: CalculationKind<AggregateDecl> = both('aggregate');
/** Columns of the table that a relation points at, written beside the pointer. */
export const bringOver: CalculationKind<BringOverDecl> = both('bringOver');
/** The rows split into groups of about equal size by one number column: the number of its group, for each row. */
export const clustering: CalculationKind<ClusteringDecl> = both('clustering');
/** Pearson's r of two number columns, with its p-value. */
export const correlation: CalculationKind<CorrelationDecl> = both('correlation');
/** One new column from an expression as data, row by row or over a window of rows. */
export const derive: CalculationKind<DeriveDecl> = both('derive');
/** One new number column from an expression that a person typed, such as `price * units`. */
export const formula: CalculationKind<FormulaDecl> = both('formula');
/** The mean and the count of one number column for each group, in the answer itself. */
export const groupBy: CalculationKind<GroupByDecl> = both('groupBy');
/** Values that the page computed itself, joined to the rows by their key. */
export const keyedColumn: CalculationKind<KeyedColumnDecl> = both('keyedColumn');
/** A place for every node of a network, as two columns. */
export const layout: CalculationKind<LayoutDecl> = both('layout');
/** The first rows by one measure, with what was left out and why. */
export const rank: CalculationKind<RankDecl> = both('rank');
/** A straight line fitted through two number columns. */
export const regression: CalculationKind<RegressionDecl> = both('regression');
/** Measures over the rows of another table that point at each row. */
export const rollup: CalculationKind<RollupDecl> = both('rollup');
