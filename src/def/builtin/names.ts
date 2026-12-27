import type { GroupByDecl, CorrelationDecl, RegressionDecl, ClusteringDecl, FormulaDecl, LayoutDecl } from './analyses.js';
import type { BringOverDecl, DeriveDecl, AggregateDecl, RankDecl, KeyedColumnDecl, RollupDecl } from './transforms.js';

/** The builtin analyses a def may name. */
export const BUILTIN_ANALYSES = ['groupBy', 'correlation', 'regression', 'clustering', 'formula', 'layout', 'bringOver', 'derive', 'aggregate', 'rank', 'keyedColumn', 'rollup'] as const;

export type BuiltinAnalysisName = (typeof BUILTIN_ANALYSES)[number];

/** An analysis named as data — one of the two forms of {@link import('../types.js').AnalysisSlot}. */
export type BuiltinAnalysisDecl =
  | GroupByDecl
  | CorrelationDecl
  | RegressionDecl
  | ClusteringDecl
  | FormulaDecl
  | LayoutDecl
  | BringOverDecl
  | DeriveDecl
  | AggregateDecl
  | RankDecl
  | KeyedColumnDecl
  | RollupDecl;
