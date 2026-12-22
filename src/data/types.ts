// Implementation and design notes in types/README.md.
export type {
  Engine, ResolvedEngine, Row, ColumnType, NamedColumn, ColumnInfo, ColumnRole, ColumnBetter,
  ColumnOrigin, ColumnScale, ColumnMeaning, ResolvedColumn, ColumnFacet,
} from './types/columns.js';
export {
  type PointClause, type ExclusiveEnd, type RangeEnd, type IntervalBounds,
  type IntervalClause, type MatchClause, type MatchValueBody, type MatchValue,
  type CellSide, type CellClause, type NeighbourhoodDerivation, type DirectedDerivation, type WalkAsk,
  type NeighbourhoodValueBody, type NeighbourhoodValue, type NeighbourhoodClause,
  type PredicateClause, cellFieldLabel, neighbourhoodFieldLabel, PAIR_CLAUSE_KINDS,
  isPairKind, clauseFields, clauseList, isPairClause,
} from './types/clauses.js';
export { type EvaluateOptions, type SortSpec, type EvaluateResult, type FindOptions, badFindReason, type FindResult } from './types/query.js';
export {
  type DataProviderCapabilities, type RejectionReason, type DataProviderRejection, reject,
  isRejection, type RelandResult, type RelandOptions, type DataProvider,
} from './types/provider.js';
