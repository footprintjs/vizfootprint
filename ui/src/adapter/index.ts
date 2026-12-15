export {
  createSessionView,
  sessionSource,
  pollingSource,
  mapPollState,
  mapSaved,
  summarizeAdopt,
  LAYOUT_DASHBOARD_VIEW_ID,
} from './sessionView.js';
export type {
  SessionView,
  DescribeOutcome,
  ApplySavedOutcome,
  SessionViewSource,
  SessionSourceInput,
  PollSourceInput,
  PollEndpoints,
  SessionViewOptions,
  SessionLike,
  RawPollState,
  RawPollPaths,
  RawPath,
  RawAdoptResult,
  RawChart, LinkEdit } from './sessionView.js';

// the aggregate act's plain words — exported because a host landing the act its own way says the same thing
export { aggregateIntent } from './sessionView.js';

export { mapCompareResult, entryLabel, entryDetail } from './compareView.js';
export type { RawCompareResult } from './compareView.js';

export { useSessionView } from './useSessionView.js';

// Layers (protocol 1.2): the ONE door for a layer's rows — a host never hand-rolls the query
export { layerRowsFor } from './layerRows.js';
export type { LayerRowsSessionLike, LayerRowsWindow } from './layerRows.js';

// The frame (protocol 1.5): the ONE door for a frame's SCALES — the host folds
// nothing itself, so an axis cannot disagree with the marks under it
export { frameFor, viewFrameFor, FRAME_ROW_LIMIT } from './frame.js';
export type { FrameSessionLike, FrameLayerRef, FrameColumn, FrameRequest, ViewFrameRequest } from './frame.js';
export { lineScaleGroup } from './lineScaleGroup.js';
export type { LineScaleGroup, LineScaleCut, LineScaleMember, LineScaleGroupResult } from './lineScaleGroup.js';

export {
  pathToRoot,
  activePath,
  stepBackTarget,
  stepForwardTarget,
  layoutBranches,
} from './stepNav.js';
export type { StepNode, BranchLayout, LaidOutNode, LaidOutEdge } from './stepNav.js';

export { HONESTY_LINE, HIDDEN_NOT_ERASED, emptyState, emptyPaths, defaultLayout, parseLayout } from './types.js';
export type {
  ClearedView,
  AdoptSummaryView,
  SessionViewState,
  CommitView,
  ViewView,
  ViewSilenceView,
  LayoutNote,
  LayerView,
  ColumnView,
  SelectionView,
  // one consumer's entry of `SelectionView.narrowedFor` — where a selection filtered nothing, by address
  NarrowedAtView,
  // …and its twin `SelectionView.travelled` — where a selection reached a consumer through a declared relation, and how
  TravelledAtView,
  RelationEndView,
  // one chart of `SelectionView.reaches` — what a selection's link sends there
  ReachedViewView,
  NotJudgedView,
  NotJudgedReport,
  BranchView,
  PathView,
  PathEventView,
  PathsView,
  CompareView,
  CompareSideView,
  CompareEntryView,
  CompareChangeView,
  BookmarkView,
  LedgerView,
  LedgerStep,
  GapView,
  ReadinessView,
  ViewEncoding,
  ChartCellView,
  LayoutPreset,
  LayoutView,
  LayoutChange,
  Actor,
  SavedSelectionView,
  SavedClauseView,
  LinkGraphView, LinkNodeView, LinkEdgeView, DeclinedEdgeView, FitView, RuleLineView, EffectiveEncodingView, ProseStatusView, ProseRefView, ClaimCheckView, ProposalView,
  // The two RECORDS that hold the prose views above: the dashboard's own words and one note's.
  // A consumer drawing either had `ProseStatusView` and no name for the thing carrying it, and
  // reached around the barrel for it (PACKAGING.md, Law 2 — widen the barrel the symbol belongs to).
  DashboardWordsView, NoteView,
  // every note on the head's lineage, whatever step is in view (`SessionViewState.notebook`), and one slot as recorded
  NotebookNote, NoteWordsView,
  // What a person PICKED for an aggregate act: the group columns and the
  // measures, in the shape the door takes and the form fills (never a tree —
  // the tree is minted at the door).
  AggregatePick, MeasurePick,
  // The Sources rows, so a host drawing its own can name what it is holding.
  TableView, SourceInfoView, RefreshRecordView, RefreshOutcomeView, RefreshDeltaView } from './types.js';
export { createViewLocators } from './viewLocators.js';

export { useViewInteractions, type ViewInteractionOptions } from './useViewInteractions.js';
