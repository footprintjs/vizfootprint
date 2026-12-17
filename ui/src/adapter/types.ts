// Implementation and design notes in model/README.md.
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
