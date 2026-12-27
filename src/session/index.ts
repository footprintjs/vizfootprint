/**
 * vizfootprint/session (L5, the live half) — `InteractionSession`, the container
 * that wires L1/L2/L3/L4/data into one live session driven by `dispatch` (R4).
 * A session is opened by `buildDashboard(def).createSession()` (see `../def`).
 */

export { bindMarkPicker } from './bindMarkPicker.js';
export { bindNetwork, type NetworkAnswer, type NetworkBinding, type NetworkGesture } from './bindNetwork.js';
export { createInteractionSession } from './session.js';
export type { InteractionSession } from './contract.js';
export { GapLedger } from './gapLedger.js';
// how a run's per-row values met the rows of ANOTHER table they landed on (`AnalysisCommit.placement`)
export type { RewrittenPlacement, RowPlacement, RowPlacementCounts } from './rowPlacement.js';
// the type a host needs to fill `SessionOptions.selection` without opening `/selection`
export type { SelectionPort } from '../selection/index.js';
export type {
  DispatchAction,
  DispatchResult,
  DispatchOptions,
  FilterRange,
  CellValues,
  // WHICH walk a neighbourhood select asks for — the one spelling of those three slots,
  // read by the agent port's fire-time judge as well as by every caller of `dispatch`
  WalkAsk,
  AnalysisCommit,
  GuardRefusalResult,
  BookmarkView,
  BranchInfo,
  TimeState,
  NotJudged,
  SeekResult,
  ReplayResult,
  ReplayedTests,
  ReplayedPlacements,
  NotMadeAct,
  RejudgedTest,
  GapRow,
  GapCode,
  GapOp,
  ViewAdapter,
  AdapterCapabilities,
  SessionOptions,
  AnalysisDeclarer,
  DeclareAnalysisOptions,
  Overview,
  OverviewOptions,
  ReachingClause,
  ViewQuery,
  ViewQueryResult,
  ViewQueryRefusal,
  // find is a READ: it moves where a person stands in one fixed order, and
  // nothing lands on the log (see `FindQuery`).
  FindQuery,
  FindInViewResult,
  MarkQuery,
  MarkCountResult,
  MarkCountRefusal,
  RowsQuery,
  RowsCountResult,
  SaveSelectionSource,
  SaveSelectionResult,
  ApplySavedOptions,
  ApplySavedResult,
  BookmarkResult,
  ViewInfo,
  ViewSilence,
  LayerInfo,
  EffectiveEncoding,
  SelectionInfo,
  // where a live clause filtered nothing, said per consumer on the overview's rows (`SelectionInfo.narrowedFor`)
  NarrowedAt,
  // …and where it TRAVELLED a declared relation instead, and how (`SelectionInfo.travelled`, `ReachingClause.via`)
  TravelledAt,
  TravelledClause,
  ClauseVia,
  // …and which charts its links reach, with the response each is sent (`SelectionInfo.reaches`)
  ReachedView,
  // …and how many rows it keeps on its own, or why that is not judged (`SelectionInfo.keeps`, `keepsNotJudged`)
  SelectionKeeps,
  KeepsNotJudged,
  // the closest real names a needs-view / needs-column refusal carries (`RefusalGap.nearest`)
  RefusalGap,
  NearestView,
  NearestColumn,
  Offer,
  AnalysisReadiness,
  FdrSummary,
  ColumnFacet,
  // BR-1 named paths + plans
  PathInfo,
  PathsListOptions,
  PathsState,
  SwitchPathResult,
  RenamePathResult,
  NewPathResult,
  CompareSide,
  CompareResult,
  BringOverResult,
  // TL-1 the trail lifecycle
  ArchivePathResult,
  RestorePathResult,
  DiscardResult,
  AdoptStep,
  AdoptPathResult,
  // RP-3 agent-authored charts
  ProposeChartInput,
  ProposeChartResult,
  ChartHypothesis,
  ChartView,
  ChartInfo,
} from './types.js';
// a view's window: the range of x / y it is asked to show (`navigate` with `window`, served on `ViewInfo.window`)
export type { ViewWindow, WindowAsk, WindowBounds } from './viewWindow.js';
// a view's sort: the order it is asked to show its rows in (`navigate` with `sort`, served on `ViewInfo.sort`)
export type { SortAsk, SortKey, ViewSort } from './viewSort.js';

// L6 `why(target)` result types (promoted P3-L6; owned by `../why`).
export type {
  AgentEventFrame,
  CommitResponse,
  CorrelationEnvelope,
  RunSlice,
  RunTrace,
  CrossTierMiss,
  CrossTierSlice,
  DroppedRef,
  RelatedCommit,
  RelatedCommitKind,
  Tier,
  TierCommit,
  TierCommitKind,
  WhyFlags,
  WhyResult,
  WhyTarget,
  WhyTargetMiss,
} from '../why/index.js';
// The online-FDR row a session produces as it walks (owned by `../fdr`, which is
// a barrel and not a door). It belongs HERE because `FdrSummary` above already
// is a list of them — `FdrSummary.ledger: readonly FdrStep[]` — so the fold and
// its row were reachable from one place and nameable from two. Observing FDR is
// this barrel's half; DECLARING it (`FdrDecl`, `FdrStepper`, and the builtin
// stepper `createLordPlusPlus`) is `../def`'s. See PACKAGING.md, Law 1.
export type { FdrStep, LedgerRowDifference } from '../fdr/index.js';
// …and the one way a row's p is put into words (a bound below 0.0001, never
// "p = 0"), so every reader that prints a ledger row prints it the same way.
export { formatPValue } from '../fdr/index.js';
export { VIEW_QUERY_DEFAULT_LIMIT, COUNT_ROWS_READ_LIMIT } from './session.js';
export { SAVED_ROWS_LIMIT } from './savedRows.js';
// what an agent's declaration may hold, as JSON — the session refuses one past it, whichever door it came through
export { AGENT_DECLARATION_MAX_BYTES } from './names/bounds.js';
export type { SavedRowsInView, SavedRowsRelated, SavedRowsResult, SavedRowsRefusal, RowsRefusal, RowsPicked } from './savedRows.js';
export type { MomentRowsResult, MomentRowsRefusal } from './momentRows.js';
export { currentNoteCitationGrant, observeNoteBookmarks, observeNoteSelections, readNoteCitation } from './noteCitation/read.js';
export type { NoteCitationAccess, NoteCitationGrant, NoteCitationResult } from './noteCitation/read.js';

// Export is a READ that carries its address (see `./export.ts`, and README.md's
// "Export is a read that carries its address"). A pure formatter + a walk over
// `viewQuery` — no subpath of its own, per PACKAGING.md Law 3.
export { exportWindows, exportFromSession, tabularText, cellString, EXPORT_PAGE_ROWS, EXPORT_ROW_CEILING } from './export.js';
export type { ExportFormat, ExportWindow, ExportRefusal, ExportWalkRefusal, ExportAsk, ExportReceipt, ExportOptions, ExportResult } from './export.js';
export type { RestorableSaved, RestorableBookmark, RestoreResult, SavedClause, SavedSelection, SavedStore, Bookmark, BookmarkStore } from '../def/types.js';

export { grantPathEventOrigins } from './orderedHistory/pathOrigin/grant.js';
export type { PathEventOriginGrant } from './orderedHistory/pathOrigin/grant.js';
export { openOrderedHistory, restoreOrderedHistory, ORDERED_ACT_KINDS } from './orderedHistory/journal.js';
export { openHistoryPages } from './historyPages/index.js';
export type { HistoryIndex, HistoryPage, HistoryPageGrant, HistoryPages, HistoryPageSource, HistoryRow, HistoryStep } from './historyPages/index.js';
export type { OrderedHistory, OrderedActKind, Checkpoint, OrderedHistoryOptions, OrderedHistoryOpenOptions, OrderedHistoryRestoreOptions } from './orderedHistory/journal.js';
export type { EarlierReaderRecords, EarlierReaderRecordsStatement } from './orderedHistory/readerRecords.js';
export { openHistoryReader, openValueOmissionReader } from './orderedHistory/reader.js';
// One act of the ordered history in one plain sentence, and the words of one commit that its chip and that sentence share.
export { actSentence, actWords, whoWords, groupedSentences, OMISSION_REASONS } from './orderedHistory/sentence/actSentence.js';
// which step back and forward lead to — the one rule, handed to `seek`; the screen's adapter calls it
export { stepBackTarget, stepForwardTarget } from './stepTargets.js';
export { clearAllActions, clearAllAction } from './clearAll.js';
// a clear of several selections lands ONE commit under this identity, naming what it cleared (`CommitRecord.clears`)
export { CLEAR_ALL_VIEW_ID, isClearAll } from '../branches/fold.js';
// …and its words: "cleared 3 selections: price, region, date"
export { clearAllWords } from './orderedHistory/sentence/clearAllWords.js';
export type { ClearableSelection } from './clearAll.js';
// the root→position chain over parent pointers (cycle-guarded): the one walk the rule and the screen's branch map use
export { branchPathOf } from './branchPath.js';
export type { StepNode } from './stepTargets.js';
export type { ActToSay, OmissionReason } from './orderedHistory/sentence/actSentence.js';
export { commitWords, commitValueWords, isSelfDescribingKind, analysisLaneWords, rangeWords, rangeEndWords } from './orderedHistory/sentence/commitWords.js';
export type { CommitWordsInput, Text } from './orderedHistory/sentence/commitWords.js';
// a condition on a column (column, comparison, typed text) as the emission a chart would land for it, or the sentence refusing it: one rule for the screen's form and an agent's tool
export { CONDITION_WORDS, conditionColumnName, conditionEmission, conditionsFor, conditionWords } from './columnCondition.js';
export type { AskedCondition, ConditionAnswer, ConditionColumn, ConditionOperator } from './columnCondition.js';
// a window act in words, with the views' labels when the caller holds them
export { windowBoundWords, windowShownWords, windowWords, type ShownChannel, type WindowShown } from './orderedHistory/sentence/windowWords.js';
// a sort act in words, and one order in words (a table's header says the same words)
export { sortAskWords, sortOrderWords, sortWords } from './orderedHistory/sentence/sortWords.js';
// What a host may add to those words: a view's label, and how many values a list names before it says how many more.
export type { WordsOptions } from './orderedHistory/sentence/options.js';
export type { HistoryGrant, ReaderState, ReaderStore, ReaderTransaction } from './orderedHistory/reader.js';
export type { NativeLinkConsumer, NativeMatchConsumer, NativeUndoConsumer, ValueOmissionConsumer } from './orderedHistory/receivers.js';

export type { ValueOmissionGrant, ValueOmissionPermissions } from './orderedHistory/valueOmission/projection.js';

export { openColumnHistory, reopenColumnHistory } from './columnHistory/owner.js';
export type { ColumnHistoryExtension, ColumnHistoryPublication, ColumnHistoryReader, ColumnHistoryTicket } from './columnHistory/owner.js';

export { openDashboardJoin } from './columnHistory/publicJoin.js';
export type { DashboardJoinApplication, DashboardJoinCustody, DashboardJoinGenesis, DashboardJoinHost, DashboardJoinOptions, DashboardJoinPublication, DashboardJoinReceiver, DashboardJoinSelection } from './columnHistory/publicJoin.js';

export { observeFacetQuery, sameFacetQueryOwner, wholeViewWindow, type ObservedFacetQuery } from './viewQueryOrigin.js';
