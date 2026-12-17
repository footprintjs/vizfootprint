/**
 * THE BUILTIN ANALYSIS RECORD — an analysis named as data.
 *
 * `AnalysisDef` and `AnalysisModule` are both CODE: the first requires
 * `build`/`toRunInput`/`readOutput` functions, the second is detected by its
 * `run` function. So until this file existed, a def that wanted the built-in
 * analyses had to be written in TypeScript — nothing resolved a NAME
 * to a factory, and `JSON.parse(text)` could never produce an analysis.
 *
 * A builtin record closes that: `{ builtin: 'groupBy', by: 'disease',
 * measure: 'cases' }` is the factory's own options, as data. The record's keys
 * ARE the factory's parameters (minus the ones that are functions — see
 * `correlation` below), which is why there is one spec table here and no
 * second vocabulary to keep in step.
 *
 * R12 firewall, as everywhere else on this boundary: every field is inert
 * data, validated against a strict allowlist and echoed verbatim; an unknown
 * builtin name, a missing option and an option of the wrong type are each
 * refused in a sentence naming the analysis and the problem, before anything
 * is constructed.
 */

export { BUILTIN_ANALYSES } from './builtin/names.js';
export type { BuiltinAnalysisName, BuiltinAnalysisDecl } from './builtin/names.js';
export type { GroupByDecl, CorrelationDecl, RegressionDecl, ClusteringDecl, FormulaDecl, LayoutDecl } from './builtin/analyses.js';
export type { BringOverDecl, DeriveDecl, KeyedColumnDecl, AggregateDecl, RankDecl } from './builtin/transforms.js';
export { BuiltinAnalysisError, isBuiltinRecord, validateBuiltinAnalysis } from './builtin/validate.js';
export { absenceByTable, keysByTable } from './builtin/context.js';
export type { BuiltinAnalysisContext } from './builtin/context.js';
export { mintedTables, builtinChannel, mintedColumnNames } from './builtin/outputs.js';
export type { MintedTable } from './builtin/outputs.js';
export { buildBuiltinAnalysis, detachedRecord, buildDetached } from './builtin/factory.js';
