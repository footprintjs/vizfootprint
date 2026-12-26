/**
 * L5 — session (`vizfootprint/agent`, the live half) · shared types.
 *
 * An {@link InteractionSession} is the container that wires ALL layers together:
 * one selection port (`src/selection`; the built-in unless
 * `SessionOptions.selection` hands in `mosaicSelection()`) + branch-capable
 * commit log (L1), the source registry + cause-clauses (L2), the data providers (D24), the declared
 * analyses (L3), and the online-FDR stepper (L4). `dispatch(action, {as})` is
 * THE single semantic entry point (R4) — the agent never synthesizes a raw
 * input event; there is no such path.
 */

export { GAP_CODES } from './types/gaps.js';
export type { NotMadeAct, RejudgedTest, ReplayedPlacements, ReplayedTests, ReplayResult } from './types/replay.js';
export type { GapCode, GapOp, GapRow, RefusalGap, NearestView, NearestColumn } from './types/gaps.js';
export type { FilterRange, CellValues, DispatchAction } from './types/actions.js';
export type { BookmarkView, BranchInfo, TimeState, NotJudged, SeekResult } from './types/time.js';
export type {
  PathInfo,
  PathsListOptions,
  PathsState,
  ArchivePathResult,
  RestorePathResult,
  DiscardResult,
  AdoptStep,
  AdoptPathResult,
  SwitchPathResult,
  RenamePathResult,
  NewPathResult,
  CompareSide,
  CompareResult,
  BringOverResult,
} from './types/paths.js';
export type {
  GuardRefusalResult,
  AnalysisCommit,
  AnalysisReadiness,
  FdrSummary,
  AnalysisDeclarer,
  DeclareAnalysisOptions,
} from './types/analysis.js';
export type { ProposeChartInput, ChartHypothesis, ChartView, ChartInfo, ProposeChartResult } from './types/chart.js';
export type { DispatchResult, DispatchOptions } from './types/dispatch.js';
export type { AdapterCapabilities, ViewSilence, ViewAdapter, SessionOptions } from './types/adapters.js';
export type { ViewInfo, LayerInfo, EffectiveEncoding } from './types/views.js';
export type {
  NarrowedAt,
  ClauseVia,
  TravelledClause,
  TravelledAt,
  SelectionInfo,
  SelectionKeeps,
  KeepsNotJudged,
  ReachedView,
  Offer,
  ClearedSelectionInfo,
} from './types/selection.js';
export type {
  NoteInfo,
  BookmarkResult,
  SaveSelectionSource,
  SaveSelectionResult,
  ApplySavedOptions,
  ApplySavedResult,
} from './types/saved.js';
export type { ReachingClause } from './types/clauses.js';
export type {
  ViewQuery,
  ViewQueryRefusal,
  ViewQueryResult,
  MarkQuery,
  MarkCountRefusal,
  MarkCountResult,
  RowsCountResult,
  RowsQuery,
  FindQuery,
  FindInViewResult,
} from './types/query.js';
export type { TableInfo } from './types/tables.js';
export type { OverviewOptions, Overview } from './types/overview.js';

/**
 * WHICH WALK a neighbourhood `select` asks for — the act's own slot, owned by
 * `../data/types.ts` beside the BODY it records ({@link NeighbourhoodValueBody}),
 * because the ask and the record are the same question either side of the walk.
 * Re-exported here so every act shape reads from one module.
 */
export type { WalkAsk } from '../data/index.js';

/** One column facet — names/types are schema; VALUES never ride here (Q8). */
export type { ColumnFacet } from '../data/types.js';
