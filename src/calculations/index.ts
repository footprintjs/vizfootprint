/**
 * `vizfootprint/calculations` — the calculations of the library, to bring along by name, and what one of your own is made
 * with. The one door of the core that needs the engine (`footprintjs`, an optional peer). See `./README.md`.
 */
export { aggregate, bringOver, clustering, correlation, derive, formula, groupBy, keyedColumn, layout, rank, regression, rollup } from './twelve/index.js';
export { allCalculations } from './all.js';
export { buildBuiltinAnalysis } from './build.js';

// What a calculation of your own is made with, and the parts of the library's own. Each function that makes one brings the
// engine along (./making/readyMade.ts). The library takes them from their own folders.
export {
  bringOverAnalysis, clusteringAnalysis, correlationAnalysis, defineAnalysis, formulaAnalysis, groupByAnalysis, layoutAnalysis, rankAnalysis, regressionAnalysis,
  traceOf,
} from './making/readyMade.js';
export { AnalysisDefError, validateAnalysisDef } from './making/index.js';
export { readRecordedScalar } from './scalarProvenance/index.js';
export type { AnalysisDef, DefinedAnalysis, ReadContext, RecordedRun, TestContext, TestDecl } from './making/index.js';
export { correlationPValue, normalApproxPValue, REGRESSION_MIN_POINTS } from './statistics/index.js';
export type { DataRow } from './statistics/index.js';
export { ols, quantileBins } from '../analysis/stats.js';
export { evaluateFormula, FORMULA_FUNCTIONS, FormulaError, formulaColumnProblems, parseFormula } from './formula/index.js';
export type { FormulaColumnType, FormulaNode, FormulaOptions, FormulaParse } from './formula/index.js';
export { bringOverColumns, BringOverError, bringOverProblems, broughtColumnName, broughtColumnNames, COUNTS_SUFFIX } from './bringOver/index.js';
export type { BringOverCounts, BringOverJoin, BringOverOptions, BringOverWork, BroughtColumns } from './bringOver/index.js';
export type { LayoutOptions } from './layout/index.js';
export type { RankTableOutput } from './rank.js';
export type { RankAnalysisOptions } from '../analysis/rankOptions.js';

// The record of each of the twelve, as a definition or an act writes it.
export { BUILTIN_ANALYSES } from '../def/builtinAnalyses.js';
export type {
  AggregateDecl, BringOverDecl, Calculation, ClusteringDecl, CorrelationDecl, DeriveDecl, FormulaDecl, GroupByDecl, KeyedColumnDecl,
  LayoutDecl, RankDecl, RegressionDecl, RollupDecl,
} from '../def/builtinAnalyses.js';
// What a keyed column's record holds, and the join counts its act answers with.
export { UNMATCHED_NAMED } from './derived/index.js';
export type { KeyedColumnOutput, KeyedJoin } from './derived/index.js';
export type { KeyedKey, KeyedPair, KeyedValue } from '../derive/keyedValues.js';
