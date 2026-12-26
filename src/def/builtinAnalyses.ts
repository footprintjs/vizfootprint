// Implementation and design notes in builtin/README.md.
export { BUILTIN_ANALYSES, isBuiltinName } from './builtin/names.js';
export type { BuiltinAnalysisName, BuiltinAnalysisDecl } from './builtin/names.js';
export type { GroupByDecl, CorrelationDecl, RegressionDecl, ClusteringDecl, FormulaDecl, LayoutDecl } from './builtin/analyses.js';
export type { BringOverDecl, DeriveDecl, KeyedColumnDecl, AggregateDecl, RankDecl, RollupDecl } from './builtin/transforms.js';
export { BuiltinAnalysisError, isBuiltinRecord, judgeRecord, validateBuiltinAnalysis } from './builtin/validate.js';
export { absenceByTable, absenceRead, keysByTable, unnamedTable } from './builtin/context.js';
export type { BuiltinAnalysisContext } from './builtin/context.js';
export { analysisRecord } from './builtin/brought/index.js';
export type { BringsAnalyses, CalculationKind, CalculationRecord } from './builtin/brought/index.js';
export type { ColumnsRead, HistoryWords, TableCut } from './builtin/kind.js';
export type { OptionsTaken, OptionType } from './builtin/spec.js';
export { BUILT_IN_KINDS, kindsFrom, kindsIn } from './builtin/kinds/index.js';
export type { Kinds } from './builtin/kinds/index.js';
export { mintedTables, mintedColumnNames, tablesMintedBy } from './builtin/outputs.js';
export type { MintedTable } from './builtin/outputs.js';
export { buildBuiltinAnalysis, detachedRecord, buildDetached, settledRecord } from './builtin/factory.js';
