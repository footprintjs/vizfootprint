/**
 * L-data — the DataProvider seam (D24, docs/RESEARCH_STATE.md).
 *
 * D24 [GROUNDED]: ONE coordination model (typed clauses), THREE execution
 * engines behind the def's data seam — memory | wasm | server | auto.
 * INVARIANT: engine choice never changes commit semantics — same clauses,
 * same CommitRecord, same replay (proven structurally in
 * `engineInvariant.test.ts`).
 *
 * `PredicateClause` is deliberately shaped to match what L1/L2 actually
 * produce, so a `CommitRecord` can be evaluated against a `DataProvider`
 * with a plain field-rename, not a translation layer:
 *   - `src/log/log.ts` `CommitRecord.kind` — `'point' | 'interval' | 'cell' |
 *     'match' | 'neighbourhood'`, `field: string`, `value: unknown`. The TWO-column
 *     kinds ({@link PAIR_CLAUSE_KINDS} — `'cell'`, `'neighbourhood'`) carry their
 *     columns in `fields`; their `field` slot holds only the display label
 *     {@link cellFieldLabel} / {@link neighbourhoodFieldLabel} mints.
 *   - `src/selection/types.ts` `CauseClauseSpec` — carries the same FIVE
 *     kinds, each with a registry-backed source. `'match'` below is the
 *     SET-1 IN-list (with `exclude` for NOT IN) that the port mints — it is
 *     NOT Mosaic's own `clauseMatch` (text search: contains / prefix /
 *     regex, `node_modules/@uwdata/mosaic-core/dist/src/SelectionClause.js:121-140`);
 *     an IN-list is a genuinely trivial predicate to add without pretending
 *     to implement Mosaic's fuzzy-match semantics.
 *
 * R14 (honest capability declaration + typed rejection, never a silent
 * no-op — the family's "honest absence" pattern, mirrored from
 * `src/analysis/types.ts:61-73`'s `DegenerateResult`) runs through this
 * whole module: `DataProvider.capabilities` declares what an engine CAN do;
 * every operation that cannot be honored returns a `DataProviderRejection`
 * (a discriminated union member, `{ ok: false, reason, ... }`), never an
 * empty/undefined stand-in for "didn't work."
 */
// WHY a type-only import from a module that imports this one: `RefreshDelta` is the answer `replaceRows` owes, and a type cycle is erased at compile time
export type {
  Engine, ResolvedEngine, Row, ColumnType, ColumnInfo, ColumnRole, ColumnBetter,
  ColumnOrigin, ColumnScale, ColumnMeaning, ResolvedColumn, ColumnFacet,
} from './types/columns.js';
export {
  type PointClause, type ExclusiveEnd, type RangeEnd, type IntervalBounds,
  type IntervalClause, type MatchClause, type MatchValueBody, type MatchValue,
  type CellSide, type CellClause, type NeighbourhoodDerivation, type WalkAsk,
  type NeighbourhoodValueBody, type NeighbourhoodValue, type NeighbourhoodClause,
  type PredicateClause, cellFieldLabel, neighbourhoodFieldLabel, PAIR_CLAUSE_KINDS,
  isPairKind, clauseFields, clauseList, isPairClause,
} from './types/clauses.js';
export { type EvaluateOptions, type SortSpec, type EvaluateResult, type FindOptions, badFindReason, type FindResult } from './types/query.js';
export {
  type DataProviderCapabilities, type RejectionReason, type DataProviderRejection, reject,
  isRejection, type RelandResult, type RelandOptions, type DataProvider,
} from './types/provider.js';
