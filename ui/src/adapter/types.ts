/**
 * The adapter contract — the ONE normalized shape every vizfootprint/ui
 * component consumes. It is deliberately framework-neutral: a plain object tree
 * with pre-derived flags, so a React hook, a Svelte store, or a vanilla render
 * loop can all read it the same way. The two supported SOURCES (an in-process
 * {@link SessionLike} or a polled state endpoint) both normalize INTO this.
 *
 * `Actor`, `ColumnFacet`, `FdrStep`, and the raw session/log shapes come from the
 * library through its public doors (`vizfootprint/cause`, `/session`, `/log` — see
 * ../../../PACKAGING.md; import them, never modify them), but the public
 * `SessionViewState` re-declares its own view-models so the contract stays
 * self-contained and stable even as the library evolves.
 */

export type { ClearedView, CommitView } from './model/commits.js';
export type {
  ColumnView,
  LayerView,
  ViewSilenceView,
  ViewView,
  EffectiveEncodingView,
  FitView,
  RuleLineView,
  ViewEncoding,
} from './model/charts.js';
export type {
  ProseStatusView,
  NoteView,
  NoteWordsView,
  NotebookNote,
  DashboardWordsView,
  ProposalView,
  ProseRefView,
  ClaimCheckView,
} from './model/prose.js';
export type {
  SelectionView,
  NotJudgedView,
  NotJudgedReport,
  ReachedViewView,
  NarrowedAtView,
  RelationEndView,
  TravelledAtView,
} from './model/selections.js';
export type {
  SourceInfoView,
  ResourceInfoView,
  MeasurePick,
  AggregatePick,
  TableView,
  RefreshDeltaView,
  RefreshOutcomeView,
  RefreshRecordView,
} from './model/tables.js';
export type { SavedClauseView, SavedSelectionView, ClearedSelectionView } from './model/saved.js';
export {
  type BranchView,
  type PathView,
  type PathEventView,
  type PathsView,
  emptyPaths,
  type CompareSideView,
  type CompareEntryView,
  type CompareChangeView,
  type CompareView,
  type BookmarkView,
} from './model/paths.js';
export type { LedgerStep, LedgerView, GapView, ReadinessView } from './model/analysis.js';
export {
  type LayoutPreset,
  type LayoutView,
  type LayoutChange,
  type LayoutNote,
  defaultLayout,
  parseLayout,
  type ChartCellView,
} from './model/layout.js';
export type { LinkEdgeView, LinkNodeView, DeclinedEdgeView, LinkGraphView } from './model/links.js';
export {
  type SessionViewState,
  HONESTY_LINE,
  HIDDEN_NOT_ERASED,
  type AdoptSummaryView,
  emptyState,
} from './model/state.js';

export type { Actor } from 'vizfootprint/cause';
