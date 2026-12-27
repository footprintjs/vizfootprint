// Implementation and design notes in builtin/README.md.
export { BUILTIN_ANALYSES } from './builtin/names.js';
export type { BuiltinAnalysisName, BuiltinAnalysisDecl } from './builtin/names.js';
export { broughtFrom, judgeCalculations, notBroughtWords } from './builtin/calculations.js';
export type { Brought, Calculation } from './builtin/calculations.js';
export type { GroupByDecl, CorrelationDecl, RegressionDecl, ClusteringDecl, FormulaDecl, LayoutDecl } from './builtin/analyses.js';
export type { BringOverDecl, DeriveDecl, KeyedColumnDecl, AggregateDecl, RankDecl, RollupDecl } from './builtin/transforms.js';
export { BuiltinAnalysisError, isBuiltinRecord, validateBuiltinAnalysis } from './builtin/validate.js';
export { absenceByTable, absenceRead, keysByTable, unnamedTable } from './builtin/context.js';
export type { BuiltinAnalysisContext } from './builtin/context.js';
export { kindOf } from './builtin/kinds/index.js';
export { mintedTables, mintedColumnNames } from './builtin/outputs.js';
export type { MintedTable } from './builtin/outputs.js';
export { detachedRecord, settledRecord } from './builtin/record.js';
