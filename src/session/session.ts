/**
 * InteractionSession — the live container that wires ALL layers together and
 * exposes `dispatch(action, {as})` as THE single semantic entry point (R4).
 *
 * Layer wiring:
 *  - L1 (log)      : one `CauseSelectionSession` — the append-only branch-capable
 *                    commit log + selection port (the built-in unless
 *                    `SessionOptions.selection` hands one in) + source registry.
 *  - L2 (selection): cause-tagged clauses, minted on the port by `log.commit` (never here).
 *  - data (D24)    : one `DataProvider` per table; predicate evaluation +
 *                    `materializeColumn` (R11's landing spot).
 *  - L3 (analysis) : declared analyses, run via `defineAnalysis`.
 *  - L4 (fdr)      : one online-FDR stepper, stepped once per declared test.
 *
 * R# served here:
 *  - R4  every interaction rides `dispatch` — there is NO raw-input path.
 *  - R1  the cause's `computedBy` is FORCED to 'system' on every analysis
 *        (never caller-supplied); `dispatch` re-validates every cause (R12 gate).
 *  - R6  a `select`/`filter` is never a test — only a declared `analyze` lands a
 *        `pValue` commit and steps the stepper.
 *  - R11 an analysis output re-enters the data space with ZERO new verbs
 *        (a materialized `cluster_id` filters through an ordinary `select`).
 *  - R14 every unhonorable request is a TYPED gap (D14 taxonomy), never dropped.
 *
 * This file is the STATE and the doors onto it. The rules that only read their
 * arguments live in the small modules beside it — the wire translations, the
 * branch-path reads, the reaching clauses, the encoding read-through, the
 * offers, the reserved names, the cause stamp, the Sources rows. `./README.md`
 * has the table and the rule for the next cut.
 */

import { settleViewQuery } from './viewQueryOrigin.js';
import { restoreSavedInto, restoreBookmarksInto } from '../def/buildDashboard.js';
import { COMMIT_ID_PREFIX, PICTURE_ID_PREFIX, BOOKMARK_ID_PREFIX, SESSION_ID_PREFIX, mintRecordId, raiseMinted } from '../def/recordIds.js';
import type { FoldEntry } from '../branches/index.js';
import type { EmissionKind } from '../links/index.js';
import { voiceOf } from '../links/index.js';
import type { Actor, Cause } from '../cause/index.js';
import { validateCause } from '../cause/index.js';
import { CauseSelectionSession, parseCommitLog } from '../log/index.js';
import type { AgentCallIdentity, CommitInput, CommitRecord, StatedApproval } from '../log/index.js';
import { parseAgentCall } from '../log/agentCall.js';
// The record → re-landing input translation, one owner for both replays (the
// L1 `replayLog` and this session's own `replay`). Not on the `/log` barrel:
// no importer outside this package has asked for it — PACKAGING.md, Law 2.
import { seekMove, namedMove } from './orderedHistory/pathOrigin/move.js';
import { pathMoveInProgress } from './orderedHistory/pathOrigin/state.js';
import { rememberDeclinedCall } from './orderedHistory/moveCalls.js';
import { landed as recordLanding, side, hydrateNavigation, bookmarkCounter, commitCounter, restoreCommitCounter, savedCounter, undoRows, prepareUndoLanding, rememberLinkLanding } from './orderedHistory/recording.js';
import { dispatchNativeUndo, takeNativeUndo, type UndoOperation } from './orderedHistory/undo/operation.js';
import { rowIdOf } from './rowIdentity.js';
import { handedRowsRefusal, keyRefusal, placementDisagreement, planPlacement, rewrittenPlacement, sameRows } from './rowPlacement.js';
import type { Placing, RewrittenPlacement } from './rowPlacement.js';
import { readSavedRows, type RowsReads, type RowsStanding, type SavedRowsPlace, type SavedRowsResult } from './savedRows.js';
import { narrowerExtent, rowsAt as positionRowsAt } from './positionRows.js';
import { readMomentRows, type MomentRowsResult } from './momentRows.js';
import { capturePathEventOverview, pathEventOverview, projectPaths, type OverviewProjection } from './pathEventOverview.js';
import { viewActsNow, type ViewActsNow } from './viewActs.js';
import { findingsByView, readFinding, type FindingAct } from '../log/chartFinding.js';
import { checkFinding } from './chartFindingRead.js';
import { actTarget, approvalOf, commitFree, declineAct, declinedDetail, readApproved, NO_COMMIT_TO_APPROVE, type Approved, type DeclinedAct } from './approvedAct.js';
import { listSessionPaths, pathToRewind } from './pathQueries.js';
import { recordById, replayInput } from '../log/log.js';
import { NO_RELATED_ROWS, type AnalysisOutput, type AnalysisRunInput, type ColumnsOutput, type RelatedRows, type TableOutput } from '../analysis/index.js';
import { recordedScalarKey } from '../analysis/scalarProvenance/index.js';
// The read-across permission: an analysis may read a table beside its own only
// where a declared relation joins the two (`../def/README.md`, "Relations").
// Imported from the module that OWNS relations, not the def barrel — the same
// rule `registerAnalysisSlot` follows, so no layer edge is added by a judge.
import { judgeAnalysisReads, neighbourhoodEndpoints, relationEdgeId } from '../def/relations.js';
// The walks themselves — rows in, ids out (`./neighbourhood.ts`): `walkRefusal`
// owns which questions are askable and `walkNeighbourhood` runs the one asked
// (with the id ceiling), so the door below judges and lands while the walking
// stays pure functions anybody can read.
import { walkNeighbourhood, walkRefusal } from './neighbourhood.js';
import { isPValue, isTestAnalogCommit, ledgerRowDifferences, ledgerRowToRecord, loggedTests, TEST_ANALOG_FIELD, type FdrStep, type HypothesisRecord, type LoggedTest, type TestAct, type UnreadableTest } from '../fdr/index.js';
import { gateChartSpec } from '../renderer/index.js';
import { holdsValue } from '../data/describeTable.js';
import { canNameSlot, cellFieldLabel, clauseFields, derivedColumnName, isPairKind, isRejection, notOnePlainValue, mintDerivedTable, mintFilledTable, neighbourhoodFieldLabel, renameClauseFields, renameRowSlots, resolveDerived, cellOf, copyRow, type CellClause, type ColumnInfo, type ResolvedColumn, type DataProvider, type DerivedColumn, type DerivedTable, type EvaluateOptions, type FilledTable, type EvaluateResult, type DataProviderRejection, type MatchClause, type MatchValue, type NeighbourhoodClause, type NeighbourhoodValue, type NeighbourhoodValueBody, type FindOptions, type FindResult, type PredicateClause, type Row, type SortSpec } from '../data/index.js';
import { isClearedSelection } from '../branches/fold.js';
import { nearColumnsOf, relationEnds, sameRelation } from './projectedRelations.js';
import { travelPositionKey } from './travelPosition.js';
import { RowCounts, type RowCountReads } from './rowCount.js';
import { keepsFragment, keepsOf, type KeepsPort } from './selectionKeeps.js';
import { copyCellValues, copyRange, newRangeIssue, type EndNames } from '../data/rangeEnd.js';
import { closestNames, withNearest } from './nearestNames.js';
import { markQueryOf, rowsQueryOf } from './markQuery.js';
import { PositionJudgement } from './positionJudgement.js';
import { travelFoldKey } from './travelFoldKey.js';
import { extentsInForce, foldGrown, growStep, nearAt, type NearFold, type SelectionStep } from './nearFold.js';
import { applyLinkOverrides, columnStanding, edgeId, impliedKinds, unmappedColumnWords, validateLinks, type LinkDecl, type ReachRelation } from '../links/index.js';

import type { ActorMeta, CauseClause } from '../selection/index.js';
import { absenceByTable, keysByTable, mintedTables, type AggregateDecl, type BuiltinAnalysisContext } from '../def/builtinAnalyses.js';
// The OTHER door to a computed table: which DECLARED table an act fills, and the sentence a read
// of one gets before the act runs (`../def/actFilled.ts` — the ONE owner of both).
import { tableFilledBy } from '../def/actFilled.js';
// GUARD 2, asked at the act's landing exactly as the carrier doors ask it (`../def/declaredTable.ts`).
import { notTheDeclaredTable } from '../def/declaredTable.js';
import { registerAnalysisSlot } from '../def/register.js';
import { tableReachOf } from '../def/tableReach.js';
import { pictureSelectionRefusal } from '../def/pictures.js';
import { copyValue, deepFreeze } from '../detach/index.js';
// the resource stamp's one fold: name → version, owned where the resource shapes are (`../source/resource.ts`)
import { resourceVersionsOf } from '../source/index.js';
import type { AnalysisSlot, DashboardRuntime, DispatchVerb, FdrStepper, RegisteredAnalysis, RelationEdge, RestorableSaved, RestorableBookmark, RestoreResult, ViewDecl, ViewEncodingDecl, SavedClause, SavedSelection, Bookmark } from '../def/types.js';
import { describeRules, landedColumnProblems, landedMeaning, refuses, validateBindings } from '../encoding/index.js';
// law 13 AT THE VALUE: whether a clause this door is about to LAND can address the column it names,
// and the words for one that cannot — the judgement and the sentence have one owner in `../encoding/frame.ts`
import { frameScaleOf, unaddressableClause, unaddressableValueRefusal } from '../encoding/index.js';
import { ENCODING_KIND } from '../links/index.js';
import { DASHBOARD_PROSE_ID, NOTE_PROSE_PREFIX, isNoteSubject, PROPOSAL_LANE, PROSE_SLOTS, fillProse, PROSE_SENTENCES, proseRefuses, proseStatus, validateProseRecord } from '../prose/index.js';
import type { ClaimCheck, ProseProposal, ProseRecord, ProseSlot, ProseStatus, ProposalStatus, ProseWorld } from '../prose/index.js';
import { ClaimChecker, citingSubjectsAt, claimKey, claimSubjectsAt, filterTravelsTo, type ClaimPort } from './claims/index.js';
import type { LinkGraph, TableReach } from '../links/index.js';
import type { Bindings, EncodingProblem, Fit } from '../encoding/index.js';
import { GapLedger, messageOf } from './gapLedger.js';
import { PublicationScope } from './publicationScope.js';
import { decideTaking, judgeSource, refusalFor, type NameWorld, type Taking } from './names/decide.js';
import { takeVouch } from './names/hostDoor.js';
import { NameLedger } from './names/ledger.js';
import { ReplayNames } from './names/replay.js';
import { declarationSizeRefusal, pairsRefusal } from './names/bounds.js';
import { isAgentDeclarer, type LandedName, type SupersededName } from './names/rule.js';
import { liveWalkQuestion, registerWalkSession, settleWalk } from './walkSelection/source.js';
import { clausesReaching, mappingsInto, narrowedByDef, narrowToJudgeable, unjudgeableColumn } from './clausesReaching.js';
import { definitionOrder, noteHow, reachesBySource, type ReachesBySource, type ReachesFragment, type ReachHows } from './reaches.js';
import { tablesInfoOf } from './tablesInfo.js';
import { stampCause } from './stampCause.js';
import { addressesOf, labelAt, layerAddressesOf, layerInfosOf, metaOf, placeOf, surfaceOf, surfacedAddressesOf, tableOf, type Place } from './layers.js';
import { computeEffectiveEncodings, fitsWithFollows, followSentence } from './effectiveEncodings.js';
import { isEarlierOfferStamp, movedWhileRunning, offerStampOf, offersOf } from './offers.js';
import { branchPathOf, commitsElsewhereThan, stepsSinceAncestor } from './branchPath.js';
import { clauseOfLive, clearAction, copyClause, kindOfAct, probeClause, recordClause, selectionAction, selectionInfoOf, walkAsked } from './wire.js';
import { WINDOW_FIELD, encodeWindow, mergeWindow, parseWindow, windowLayoutId, windowScope } from './viewWindow.js';
import { askOfRecorded, judgeWindowAsk, windowOfView, type WindowContext } from './windowAsk.js';
import { SORT_FIELD, encodeSort, sortLayoutId, sortScope } from './viewSort.js';
import { judgeSortAsk, sortAskOfRecorded, sortOfView, type SortContext } from './sortAsk.js';
import { ANALYSIS_FIELD, ANNOTATION_FIELD, CHART_FIELD, DASHBOARD_ACTOR_META, LAYOUT_SOURCE_META, LAYOUT_VALUE_MAX, NOTE_ACTOR_META, RESERVED_PROBE_FIELDS, analysisActOf, chartViewId, encodingViewId, linkViewId, type AnalysisAct } from './namespaces.js';
import { why } from '../why/index.js';
import { bindPointAppend, registerPointSession } from './pointApproval/native.js';
import { CLEAR_ALL_SOURCE_META, clearAllAction, clearedInForce, nothingToClear, readClearAsk } from './clearAll.js';
import type { FindDoor, ReadRefusal, ViewReach, ViewReachRefused } from './viewReadTypes.js';
import type { RuntimeSnapshot } from 'footprintjs';
import type { AgentEventFrame, CommitResponse, RelatedCommit, WhyResult, WhyTarget } from '../why/index.js';
import {
  ANALYSIS_VIEW_PREFIX,
  ANNOTATION_VIEW_PREFIX,
  BranchRefs,
  CHART_VIEW_PREFIX,
  ENCODING_VIEW_PREFIX,
  LAYOUT_VIEW_PREFIX,
  LINK_VIEW_PREFIX,
  foldDiff,
  foldStateAt,
  planBringOver,
  planUndo,
  slugForCommit,
  uniqueSlug, ENCODING_SET_FIELD, isEncodingSet, encodingSetOf , PROSE_VIEW_PREFIX, CLEAR_ALL_FIELD, CLEAR_ALL_VIEW_ID, clearsOf } from '../branches/index.js';
import type { PlanRecipe } from '../branches/index.js';
import type {
  Offer,
  AdoptPathResult,
  AdoptStep,
  AnalysisCommit,
  ArchivePathResult,
  BranchInfo,
  BringOverResult,
  CellValues,
  ChartHypothesis,
  ChartInfo,
  ChartView,
  BookmarkView,
  ColumnFacet,
  CompareResult,
  AnalysisDeclarer,
  DeclareAnalysisOptions,
  DiscardResult,
  DispatchAction,
  DispatchResult,
  FindQuery,
  FindInViewResult,
  MarkQuery,
  MarkCountResult,
  RowsQuery,
  RowsCountResult,
  GapCode,
  GapOp,
  DispatchOptions,
  NearestView,
  NearestColumn,
  RefusalGap,
  GapRow,
  LayerInfo,
  NewPathResult,
  Overview,
  OverviewOptions,
  PathInfo,
  PathsListOptions,
  PathsState,
  ProposeChartInput,
  ProposeChartResult,
  RenamePathResult,
  ReplayResult,
  RestorePathResult,
  SeekResult,
  SessionOptions,
  SwitchPathResult,
  TimeState,
  AnalysisReadiness,
  ViewAdapter,
  EffectiveEncoding,
  NoteInfo,
  NarrowedAt,
  ReachingClause,
  ClauseVia,
  TravelledAt,
  TravelledClause,
  ViewQuery,
  ViewQueryResult,
  WalkAsk,
  SaveSelectionSource,
  SaveSelectionResult,
  ApplySavedOptions,
  ApplySavedResult,
  BookmarkResult,
  TableInfo,
  ViewSilence,
  RejudgedTest,
  ReplayedTests,
} from './types.js';

/** The overview's counts when none is asked for, or none is reached: one shared empty map, never written. */
const NO_ROW_COUNTS: ReadonlyMap<string, number> = new Map();

/**
 * Per-invocation provenance the session captures DURING a `declareAnalysis` (the
 * L6 `why()` inputs — gathered live, never post-processed). One record per
 * analysis result that landed a commit.
 */
interface WhyProvenance {
  readonly analysisId: string;
  /** The viz commit `declareAnalysis` landed for this invocation. */
  readonly declaringCommitId: string;
  /** The select/filter commits that formed the analysis input (empty for a full-table transform). */
  readonly inputSelectionCommitIds: readonly string[];
  /** The footprintjs run this analysis executed (the kernel tier), if it ran. */
  readonly snapshot?: RuntimeSnapshot;
  /** The kernel state key the target's value lives under (column name / resolved scalar key). */
  readonly kernelKey?: string;
  /** The cross-tier join key stamped on the landed commit. */
  readonly correlationId?: string;
  /** kind:'test' — the online-FDR ledger row. */
  readonly fdrStep?: FdrStep;
}

/** How many journal records the overview carries (the latest) — a poll must not grow without bound; `dashboard.journal()` holds them all. Placeholder until measured. */
const JOURNAL_TAIL = 50;


/** The public session surface (family-symmetric with hcifootprint's Session). */
export interface InteractionSession {
  readonly log: CauseSelectionSession;
  /**
   * WHICH session this is — `sess1`, `sess2`, … minted from a counter on the
   * DASHBOARD, so two sessions on one dashboard can never carry the same id
   * (the commit-id counter's reasoning, one door along). A served answer
   * carries it as `basis.session`: two sessions fold the same log at two
   * cursors and hold two of their own ledgers, so a part cached from one is
   * not a part of the other's answer.
   *
   * UNIQUE WITHIN ONE BUILT DASHBOARD, AND NOWHERE ELSE. The counter is made by
   * each `buildDashboard` / `buildDashboardAsync` call (a refresh keeps it), it
   * is not written to the log and a replay does not raise it, so two dashboards
   * — even two builds of one definition — each open their first session as
   * `sess1`. The library keeps no store by it — a grant, a history reader and
   * an overview reader all hold the session OBJECT and compare it by identity —
   * and it hands it out in one reference: a compact analysis result's
   * `retrieval.sessionId` (`AnalysisRetrievalReference`). A host that keeps
   * parts, references or answers across more than one dashboard keys them by
   * its own name for the dashboard as well as this.
   */
  readonly id: string;
  /**
   * The DEFINITION this session's dashboard was built from, digested once at
   * build (`Dashboard.revision`). A served answer carries it as
   * `basis.revision` — what a reader compares before trusting a part it
   * cached across a rebuild.
   */
  readonly revision: string;
  readonly defaultTable: string;
  readonly defaultActor: Actor;
  /** The ACTIVE branch head — the tip of the lineage linear commits extend (moves only when an act lands a commit). */
  readonly head: string | null;

  /**
   * Move the read-only CURSOR to a prior commit and rebuild the resolved fold
   * (visible selections + materialized columns) as the pure fold of the branch
   * path root→commitId. The active head is UNCHANGED — seek is navigation, not
   * mutation, and refunds no alpha. The NEXT act parents from the cursor, so a
   * dispatch/declareAnalysis from a past cursor branches (see the file header).
   *
   * `opts.agentCall` is the caller's own identity for the move (`toolCallId`,
   * optional `runId`), checked the way a dispatch checks it. An ordered history
   * keeps it BESIDE the move's row, keyed by the row's id, in one optional
   * checkpoint part (`moveCalls`); the row itself is unchanged, and a history
   * whose moves name no caller writes no part. `history.at()` and the readers
   * never give it. One that is not an identity is refused before the cursor moves. Which commit back and forward
   * lead to is `stepBackTarget` / `stepForwardTarget` (`./stepTargets.ts`).
   */
  seek(commitId: string, actor?: Actor, opts?: { readonly agentCall?: AgentCallIdentity }): SeekResult;

  /** The current read-only cursor position (the parent the next act commits from). */
  cursor(): string | null;

  /**
   * REPLAY A WHOLE LOG INTO THIS SESSION — the door a static export walks
   * through. Accepts the records, or the JSON string `serializeLog` produced.
   *
   * A replay is a BEGINNING, not a merge: a session that already holds commits
   * refuses, because merging two histories is unsafe here (ids collide, parent
   * chains cross) and stays that way. Everything else is judged first too — the
   * shape, the duplicate ids, the dangling parents, the cycles — and a refusal
   * moves nothing at all.
   *
   * Then every record lands VERBATIM, ids kept, so a bookmark, a saved picture
   * or a prose ref that names a commit id still resolves; the dashboard's
   * commit-id counter is raised past every id landed so none can be minted
   * twice; the fold, the refs and the cursor come back as the walk left them;
   * and every analysis this session declares that WROTE A COLUMN is
   * re-performed at its own position, because a log records that an act
   * happened and never the values it wrote. What could not be re-performed is a
   * gap, never a silence. See `./README.md`, law 6.
   */
  replay(log: readonly CommitRecord[] | string): Promise<ReplayResult>;

  /**
   * The divergent lineages in the append-only branch DAG (R8), one per leaf
   * (tip) commit, with the active branch flagged. Derived from the parent-pointer
   * topology; old branches always stay in this list (and in the FDR denominator).
   */
  branches(): readonly BranchInfo[];

  // ── named paths (BR-1: refs + HEAD beside the log; journaled ref-events) ────

  /**
   * The NAMED paths: name, tip, step count, last logical timestamp, active flag.
   * ARCHIVED paths are hidden here (TL-1) — pass `{ includeArchived: true }` to
   * list them too, each flagged `archived: true`. Hidden, never erased.
   */
  paths(opts?: PathsListOptions): readonly PathInfo[];

  /**
   * Switch to a named path: seek to its tip, rebuild the fold there, and make
   * that lineage ACTIVE (HEAD attaches to the ref; the next act advances it).
   * Journaled as a ref-event. Unknown name → typed gap.
   */
  switchPath(name: string, actor?: Actor): SwitchPathResult;

  /** Rename a path (HEAD follows if attached). Journaled. Unknown/collision/invalid → typed gap. */
  renamePath(from: string, to: string, actor?: Actor): RenamePathResult;

  /**
   * Start a NEW named path at a prior commit: creates the ref there (name
   * auto-slugged from that commit's cause when omitted), attaches HEAD, and
   * seeks the cursor to it — the next act extends the new path. Journaled.
   */
  newPathAt(commitId: string, name?: string, actor?: Actor): NewPathResult;

  /**
   * Compare two positions — path names or commit ids. Returns the common
   * ancestor plus the structured state diff (changed / onlyA / onlyB across
   * selections, encodings, and analyses — the `branches/` foldDiff), enriched
   * with per-side ROW COUNTS under each side's folded selections.
   */
  compare(aRef: string, bRef: string): Promise<CompareResult>;

  /**
   * Bring a commit from another path over to the current position
   * (cherry-pick): plan via `branches/` (conflicts = same key touched on this
   * path since the common ancestor, named by the overriding commit id — the
   * plan still executes), then land it through NORMAL dispatch as an ordinary
   * commit whose cause carries `replayedFrom` (+ `conflicts` when any).
   */
  bringOver(commitId: string, opts?: { as?: Actor }): Promise<BringOverResult>;

  /**
   * Undo a commit (revert): restore the state key's value at that commit's
   * PARENT — including "absent at parent → clear". Same plan/execute split as
   * `bringOver`; the landed cause carries `revertOf` (+ `conflicts` when any).
   * An analysis or annotation commit is honestly not undoable (typed gap).
   */
  undo(commitId: string, opts?: { as?: Actor }): Promise<BringOverResult>;

  // ── the trail lifecycle (TL-1: never erase the record — erase the VIEW) ─────

  /**
   * HIDE a path: it keeps its name, its tip, and every one of its commits, but
   * drops out of `paths()`, the pill, and step-nav routing. `compare()` and
   * `why()` still accept it, and the FDR ledger still counts the tests that
   * were run on it — hiding a dead end never refunds alpha.
   *
   * Archiving the path HEAD rides DETACHES HEAD at that path's tip: you keep
   * standing where you were, but on no named path, so the next act starts a
   * fresh named one rather than quietly re-advancing what you just hid. The
   * last visible path cannot be archived (typed gap).
   */
  archivePath(name: string, opts?: { as?: Actor }): ArchivePathResult;

  /** The exact inverse of {@link archivePath} — the path is listed again, unchanged. */
  restorePath(name: string, opts?: { as?: Actor }): RestorePathResult;

  /**
   * DISCARD everything after a point on your own path: the path's ref moves
   * back to `at` (default: the cursor) and the abandoned future is kept as a
   * system-named ARCHIVED path — one ref-journal transaction, zero deletions.
   * The old tip still folds to exactly the same state and one restore brings
   * its name back.
   *
   * Which path moves: the one HEAD rides, if `at` is on it; else — while
   * detached — the single visible path that continues past `at`. Pointing at a
   * commit that is not on your own line of work is a typed gap (only your own
   * future is discardable), and so is a fork point with two futures.
   */
  discardFromHere(opts?: { at?: string; as?: Actor }): DiscardResult;

  /**
   * ADOPT another path's work into yours (merge by replay): every step the
   * source took since the common ancestor is re-planned against where you
   * stand and re-landed IN ORDER through ordinary dispatch, each as a normal
   * commit tagged `replayedFrom` (+ `conflicts` when your path already touched
   * the same state). Steps that cannot be replayed are honestly SKIPPED with a
   * per-step reason — never silently dropped.
   *
   * The source path is left completely untouched (it is not archived — that is
   * your call afterwards). A replayed analysis genuinely RE-RUNS here and
   * spends its own alpha, exactly as `bringOver` does: results are never copied
   * across paths. A step whose replay THROWS (an analysis stage, a mounted
   * adapter) is reported as a skip with the thrown message and files a gap —
   * the run continues, and the caller always gets its report.
   */
  adoptPath(name: string, opts?: { as?: Actor; agentCall?: AgentCallIdentity; correlationId?: string; approval?: StatedApproval }): Promise<AdoptPathResult>;

  /** Register a view adapter under a declared view identity (R3). */
  mountView(viewId: string, adapter: ViewAdapter): { ok: true } | { ok: false; gap: RefusalGap };

  /** THE single semantic entry point (R4). */
  dispatch(action: DispatchAction, opts?: DispatchOptions): Promise<DispatchResult>;

  /** Run a declared analysis: stamp cause, land the AnalysisCommit, step L4, materialize columns (R11). */
  declareAnalysis(id: string, opts?: DeclareAnalysisOptions): Promise<AnalysisCommit>;

  /**
   * RP-3 — an agent PROPOSES a chart at runtime as a Vega-Lite spec, through a
   * GOVERNED pipeline, never trust-and-render (renderer-protocol.md §5 / D28):
   *   schema-valid → capability-check (no host-owned transforms, no unsupported
   *   composition) → registered as a HYPOTHESIS in the LORD++ ledger BEFORE it
   *   renders → registered as a session view under `chart:${id}` with
   *   agent-authored provenance.
   * Any stage failure lands a TYPED gap (chart-invalid-spec |
   * chart-transforms-not-owned | chart-unsupported-composition |
   * chart-hypothesis-rejected) and renders NOTHING — the agent reads the reason
   * back and repairs. A rejected proposal never registers a hypothesis and so
   * never advances the FDR wealth ("alpha spent only on real claims").
   */
  proposeChart(input: ProposeChartInput, opts?: { as?: Actor; agentCall?: AgentCallIdentity; approval?: StatedApproval }): Promise<ProposeChartResult>;

  /** The agent-authored charts registered this session (with their gated specs) — the host's render source. */
  charts(): readonly ChartView[];

  /** Register (and validate) an analysis under `id` at runtime. */
  registerAnalysis(id: string, slot: AnalysisSlot): void;
  hasAnalysis(id: string): boolean;
  analysisIds(): string[];
  /**
   * Who declared the analysis now in force under `id`, or `undefined` for an id
   * the session does not know. Read-only, and read from the record: the act's
   * own commit names its actor, so the answer survives a replay. The agent door
   * asks it before an agent's declaration may take an id.
   */
  analysisDeclaredBy(id: string): AnalysisDeclarer | undefined;

  /**
   * The L6 cross-tier `why(target)` — the MINIMAL commit set the target depends
   * on, machine-shaped (viz declaring + input-selection commits, agent frame,
   * kernel stages), or a typed miss. FIVE target kinds, ONE join: a
   * materialised COLUMN, a SCALAR/hypothesis (analysis id), a view's WORDS
   * (`{viewId, slot}`), what a view HOLDS (`{kind:'selection', viewId}`) and
   * what a view SHOWS (`{kind:'chart', viewId}`) — each with its own anchor
   * law, all through one algorithm (`../why/README.md`). Pass a
   * caller-harvested `agentEventLog` (sanctioned `EventMeta` frames) to thread
   * the agent tier; omit it for an honest `no-agent-tier` miss.
   */
  why(target: WhyTarget, opts?: { agentEventLog?: readonly AgentEventFrame[] }): WhyResult;

  /**
   * THE COMMITS — the door every reader of the trace walks through, instead of
   * reaching into `log.records` and deciding for itself which question it is
   * asking.
   *
   * The scope is REQUIRED because the two answers are two different claims,
   * and Law 5 (`README.md`) exists because nothing in the code used to say
   * which one a read meant:
   *
   * - `'path'` — the commits on the branch path at the cursor, root→cursor:
   *   everything this position could have seen. This is what a read answering
   *   *what is true* or *what happened* wants. A null cursor is an empty path.
   * - `'anywhere'` — every commit in the log, all branches, in arrival order.
   *   This is what a read answering *what exists anywhere in this history*
   *   wants: a branch map to draw, an id set to verify a citation against.
   *
   * ```ts
   * s.commits('path').slice(-6);                      // the last acts THIS position saw
   * new Set(s.commits('anywhere').map((r) => r.id));  // does this id name a commit at all?
   * ```
   *
   * `'anywhere'` and not `'history'`: a scope word that can be heard as *the
   * past* — the commits BEHIND the cursor — would be ambiguous in exactly the
   * way this law exists to remove. These two words are the law's own, so the
   * door teaches it: what is TRUE on a path, against what EXISTS anywhere.
   *
   * Detached either way, at no cost: the log hands out a frozen array of
   * frozen records, and a path is a fresh array over those same records.
   */
  commits(scope: 'path' | 'anywhere'): readonly CommitRecord[];

  /** The gap ledger (R14 / D14). */
  gaps(): readonly GapRow[];
  readonly gapLedger: GapLedger;

  /** The online-FDR audit trail (one row per declared test). */
  ledger(): readonly FdrStep[];
  bookmarkViews(): readonly BookmarkView[];

  /** Rows under the current selection (across all views). */
  selectedRows(table?: string): Promise<readonly Row[]>;

  /**
   * The clauses that reach one view through the link graph at the cursor —
   * its own clause excluded, each edge's response and field mapping applied,
   * a cleared source remembered per the edge's `onClear`. The engine, not a
   * renderer, owns which gestures reach a view: the sheet and the charts read
   * the same answer.
   */
  clausesFor(viewId: string): readonly ReachingClause[];

  /**
   * One window of rows for the sheet: sorted, offset, with a row identity per
   * row. Every window is ONE evaluate on the engine (the sort is a cached
   * permutation there; a brush never rebuilds it). Reads only — scrolling
   * lands no commit. Refused with a sentence, never a fabricated window.
   */
  viewQuery(query?: ViewQuery): Promise<ViewQueryResult>;

  /**
   * WHERE IS THE NEXT MATCH — the sheet's Ctrl+F, answered by the engine.
   *
   * A READ, and the narrowest one: it moves where a person STANDS in one fixed
   * order (as a scroll does) and nothing lands on the log. It never filters —
   * the rows are the same before and after — so it is safe to press repeatedly.
   * An agent that wants fewer rows FILTERS, which is an act with a cause.
   *
   * The position it answers is the `offset` a window opens at to show that row,
   * because both questions resolve the view through one helper (`viewClauses`)
   * and the engine counts positions in the same order the window is read in.
   * An engine that cannot answer it is refused (`unsupported-find`) rather than
   * walked over row by row here.
   */
  findInView(query: FindQuery): Promise<FindInViewResult>;

  /**
   * HOW MANY ROWS ONE MARK HOLDS — a pointer at a mark, counted: the rows of
   * `value` on `field` under the clauses that reach the view, of the rows the
   * view keeps under them. Two engine counts, read at the call, never kept.
   * A read only: nothing lands, no gap is filed, and the answer is the same
   * however often it is asked.
   */
  countMark(query: MarkQuery): Promise<MarkCountResult>;

  /**
   * HOW MANY ROWS A VIEW HOLDS — a pointer at a whole view or a whole column,
   * counted: `of` is the rows the view keeps under the clauses that reach it;
   * `rows` is how many of them hold a value on `field` (`holdsValue`), or all
   * of them when no field is named. Engine counts, or on the memory engine at
   * most `COUNT_ROWS_READ_LIMIT` cells read back (past it: `notJudged:
   * 'over-limit'`), read at the call, never kept. A read only, refused in
   * `countMark`'s words: nothing lands, no gap is filed.
   */
  countRows(query: RowsQuery): Promise<RowsCountResult>;

  /**
   * Every table name readable AT THE CURSOR: the declared ones, then the
   * derived ones an act cut on this branch (`src/data/derivedTables.ts`).
   *
   * The declared list does not move, which is why it cannot be the answer a
   * walker gets: an aggregate is a table on the branch whose act cut it and
   * nowhere else, so seeking past that act makes the name stop being a table.
   */
  tablesAt(): readonly string[];

  /**
   * SAVED SELECTIONS ARE SAVED LOGIC. `saved()` lists the named pictures (the
   * store beside the log). `saveSelection`
   * names every live clause, one view's, or explicit conditions — it lands NO
   * commit. `applySaved` is the act: one ordinary select/filter commit per
   * condition under one cause and one correlation id (`replace` clears the
   * other live filters first), honest per condition about what could not land.
   */
  saved(): readonly SavedSelection[];
  saveSelection(name: string, source: SaveSelectionSource, as?: Actor): SaveSelectionResult;
  /** Rename a picture — free: a note links its `id`, so the link survives (only the words it shows may go stale). `by`/`at` stay the creation stamp; `editedBy`/`editedAt` record the rename. */
  renameSaved(from: string, to: string, as?: Actor): SaveSelectionResult;
  forgetSaved(name: string): SaveSelectionResult;
  applySaved(name: string, cause: Cause, opts?: ApplySavedOptions): Promise<ApplySavedResult>;
  /** Put saved selections back whole (a host's persistence) — judged, never re-stamped; refused entries named, and any record the store had to re-id said so. */
  restoreSaved(list: readonly RestorableSaved[]): RestoreResult;
  /**
   * THE ROWS A SAVED SELECTION HOLDS, for a pointer — a READ (nothing lands):
   * the default table's rows that pass every condition, by the ids a window
   * names them by, and how many of them the live selections keep here. A
   * picture whose rows cannot be read exactly is refused in words, never
   * answered with fewer rows (`./savedRows.ts`).
   */
  savedRows(savedId: string): Promise<SavedRowsResult>;
  /**
   * THE ROWS A MOMENT SELECTED, for a pointer — a READ (nothing lands): the rows
   * the selections in force at one commit picked, as the rows stood at THAT
   * commit (its extent; a version moved since is refused `data-replaced`,
   * `version-unknown` or `version-incomparable`, never answered with today's
   * rows), by the same read `savedRows` answers with (its refusals, limit,
   * per-view counts, relations). A commit the session does not hold is refused
   * `not-held`; a moment with no selection in force picks no rows and is refused
   * `no-selection`, never answered with every row (`./momentRows.ts`).
   */
  rowsAt(commitId: string): Promise<MomentRowsResult>;

  /**
   * BOOKMARKS — names on moments, beside the log. `bookmarks()` lists the
   * records; `bookmark(name, commitId?)` names a commit (the cursor by
   * default) and lands NOTHING; a bookmark name points at one moment. The
   * `bookmark` dispatch verb is the same act. `bookmarkViews()` is the wire's
   * view of the same bookmarks (label + the commit + its position in the log).
   */
  bookmarks(): readonly Bookmark[];
  bookmark(name: string, commitId?: string, as?: Actor, description?: string): BookmarkResult;
  /** Change a bookmark's words (null clears them) — `editedBy`/`editedAt` record the change; who bookmarked the moment and when stay as they were. */
  describeBookmark(name: string, description: string | null, as?: Actor): BookmarkResult;
  /** Rename a bookmark — free: a note links its `id`, so the link survives (only the words it shows may go stale). */
  renameBookmark(from: string, to: string, as?: Actor): BookmarkResult;
  forgetBookmark(name: string, as?: Actor): BookmarkResult;
  restoreBookmarks(list: readonly RestorableBookmark[]): RestoreResult;

  /**
   * The current channel→field visual-encoding map at one ADDRESS,
   * branch-scoped at the cursor (the `reencode` verb's fold — SPEC Q6 8th
   * verb). A view under its id; a LAYER under `viewId~layerId`, whose answer
   * is the `initial` its declaration states (nothing can re-encode a layer, so
   * nothing moves it). Empty if the place declares no bindings or is unknown.
   * Synchronous — no backend read, unlike `overview()` (which also exposes
   * this per view and per layer).
   */
  viewEncodings(address: string): Readonly<Record<string, string>>;

  /** The structured `whats_here` projection (views/selections/analyses+readiness/fdr/gaps). */
  overview(options?: OverviewOptions): Promise<Overview>;
}

/** A window's default size (placeholder): a page a grid can hold without holding the table. */
export const VIEW_QUERY_DEFAULT_LIMIT = 200;

/**
 * The most cells `countRows` reads back to judge a column on an engine that does not run SQL (the memory engine,
 * where a NaN or an invalid Date stays in the row and no clause can name it). A hover is asked often: past this
 * many rows under the view's clauses the column is not judged (`notJudged: 'over-limit'`, with the words), never
 * read in part. An engine that runs SQL is asked two counts instead and reads no cell: the landing writes NaN and
 * an invalid Date as NULL there (`../data/landing.ts`), so its IS NULL count is the rule.
 */
export const COUNT_ROWS_READ_LIMIT = 100_000;

/** The one frozen empty map every "this view binds nothing" answer shares. */
const EMPTY_BINDINGS: Readonly<Record<string, string>> = Object.freeze({});
/**
 * The reach at the cursor (`tableReachAt`): `TableReach` plus the tables whose
 * column list here is what the engine LANDED — the definition declared none,
 * `runtime.landedColumns` spoke. Named because one judgement differs for them
 * (`narrowedAt`: an aim that missed stays unmarked where a landing is the only
 * reason it was found); every other reader treats the list as any other.
 */
interface ReachAt extends TableReach {
  readonly landed: ReadonlySet<string>;
}

/**
 * WHAT THE ENGINE SAID ABOUT ONE LANDED CLAUSE'S ROWS
 * (`InteractionSessionImpl.travelledByCommit`): for every near column of every
 * relation the source's table has (`nearColumnsOf`), the near values its rows
 * held under the clause — or the engine's refusal — and the data versions they
 * were folded at. It holds NO consumer and no edge: which consumers a clause
 * travels to is read at the cursor, from the graph and the columns there
 * (`travelOf`), so a `link` or `analyze` commit, a seek or an undo moves the
 * answer and the record never needs folding again for it.
 *
 * WHY the versions ride the record: the near values are a fact about ROWS, and
 * a re-land moves them. The record carries every declared table's version as
 * of the fold (`versionsNow`), and a record whose versions have moved is folded
 * again at the next door that can ask an engine (`retravelStale`), never
 * re-judged by a synchronous read.
 */
interface TravelRecord {
  readonly at: Readonly<Record<string, string | null>>;
  readonly near: ReadonlyMap<string, NearFold | ReadRefusal>;
}

/** No derived column on this table — the shared empty answer {@link Session.derivedAt} hands back. */
const EMPTY_DERIVED: ReadonlyMap<string, DerivedColumn> = new Map();
/** No derived table anywhere on this dashboard — the shared empty answer `derivedTablesAt` hands back. */
const EMPTY_DERIVED_TABLES: ReadonlyMap<string, DerivedTable> = new Map();
const EMPTY_FILLED_TABLES: ReadonlyMap<string, FilledTable> = new Map();
/** No slot at the cursor carries a claim: nothing checked, every ref served as stored. */
const NO_CHECKS: ReadonlyMap<string, readonly ClaimCheck[]> = new Map();

/** No column landed — the shared empty slot map an analysis that wrote nothing carries. */
const EMPTY_SLOTS: ReadonlyMap<string, string> = new Map();

/** Source address → consumer address → the clause as it travelled there: what `clausesReaching` reads (`travelledSets`). */
type TravelledSets = ReadonlyMap<string, Readonly<Record<string, TravelledClause>>>;

/** How a declaring act stands to the declaration in force under its id (`declaringHow`). */
type Declaring = 'new' | 'same' | 'adopts';

/**
 * The name rule's part of one act (`performAnalysis`): `rowsRead` once its rows
 * are read, `admit` synchronously before its commit — the refusal, or what the
 * commit records — and `confirm` with the commit that landed. `agent`: the act
 * introduces names with an agent's authority, so the writers ask the source law
 * of reads-alike too.
 */
interface ActGate {
  readonly agent: boolean;
  readonly rowsRead?: (rows: readonly Row[]) => string | undefined;
  readonly admit: (lands: readonly LandedName[]) => { readonly refusal: string } | { readonly supersedes: readonly SupersededName[]; readonly adopts: boolean };
  readonly confirm: (commitId: string) => void;
  /** Called once when the act ends, however it ends. */
  readonly ended?: () => void;
}


/** The error an act on an id nothing declares throws. */
const unknownAnalysis = (id: string): Error => new Error(`vizfootprint: unknown analysis "${id}" — declare it in the def or pass { def }`);

/** Nothing travels — the shared answer on a dashboard that declares no relation (`travelledSets`). */
const NO_TRAVEL: TravelledSets = new Map();

/** No near values folded — the shared answer for a landing with no {@link TravelRecord} (`travelledSets`). */
const NO_NEAR_FOLDS: ReadonlyMap<string, NearFold | ReadRefusal> = new Map();

/** Where a run's per-row values land (`InteractionSessionImpl · placementFor`): joined, refused in words, unreadable, or in row order (`undefined`). */
type Placed = Placing | { readonly refusal: string } | ReadRefusal | undefined;


/**
 * ONE EDGE'S CROSSING as the two travel strategies see it (`travelBySemiJoin`,
 * `travelByIdentity`): the source's address and table, the consumer's address
 * and table, and the relations the edge carries (`LinkEdge.via`). Cut out of
 * the edge once by `travelOf`, after the gates both arms share, so an arm
 * reads five named facts rather than a `LinkEdge` and two table lookups.
 */
interface Crossing {
  readonly from: string;
  readonly target: string;
  readonly sourceTable: string;
  readonly table: string;
  readonly via: readonly ReachRelation[];
}

/** The subject-independent half of a prose record's staleness world at the cursor. */
interface ProseWorldNow {
  readonly filters: Readonly<Record<string, unknown>>;
  readonly columns: Set<string>;
  readonly analyses: Set<string>;
}


/** How the session's door names a range's ends in a refusal: `the low end of the range`, as its end rule always has. */
const RANGE_END_NAMES: EndNames = (at) => `${at === 0 ? 'the low end' : 'the high end'} of the range`;

class InteractionSessionImpl implements InteractionSession {
  readonly log: CauseSelectionSession;
  readonly id: string;
  readonly revision: string;
  readonly defaultTable: string;
  readonly defaultActor: Actor;
  readonly gapLedger = new GapLedger();

  private readonly runtime: DashboardRuntime;
  private readonly adapters = new Map<string, ViewAdapter>();
  private readonly localAnalyses = new Map<string, RegisteredAnalysis>();
  /**
   * id → the commit whose act brought the session-local declaration now in
   * force, or `null` when the host's own `registerAnalysis` put it there (no
   * act, no commit). Kept beside `localAnalyses` and written wherever it is: a
   * replay rebuilds both from the log, so the answer never lives only here.
   */
  private readonly localDeclaredBy = new Map<string, string | null>();

  /**
   * The act no agent made whose NEW declaration it registered at once: who
   * brought it, and whether the act has ended. While its commit has not landed,
   * `analysisDeclaredBy` answers from here (`unlanded`) — only while the
   * module in force is still the one that act brought.
   */
  private readonly broughtBy = new Map<string, { readonly module: RegisteredAnalysis; readonly actor: Actor; ended: boolean }>();
  /** Did the host state the session's actor (`createSession({ as })`)? The name rule's refusals say how to when nothing did. */
  private readonly actorStatedBySession: boolean;
  /** The names committed acts are still writing (`./names/ledger.ts`) — bookkeeping only an agent's judgement reads. */
  private readonly names = new NameLedger();
  private readonly activeFilters = new Map<string, PredicateClause>();
  /** viewId → the latest still-active select/filter commit id (the L6 input-selection provenance). */
  private readonly activeFilterCommits = new Map<string, string>();
  /**
   * ADDRESS → its current channel→field visual-encoding map (the `reencode`
   * fold; SPEC Q6 8th verb). Keyed by the same addresses every other fold and
   * the map itself are (`./layers.ts` · `addressesOf`): a view under its id, a
   * LAYER under `viewId~layerId` — see {@link rebuildFold} for why a layer's
   * declared `initial` seeds it.
   */
  private readonly activeEncodings = new Map<string, Record<string, string>>();
  /**
   * R4 — viewId → channel → the commit that landed the binding live there.
   * Last-wins and cleared exactly like {@link activeEncodings}, and NOT seeded
   * from the def: a declared `initial` binding has no commit, and a fold that
   * invented one would let `why({kind:'chart'})` name a commit that never
   * happened. The three commit-id twins exist for one reason —
   * {@link activeFilterCommits} already proved a fold that carries only VALUES
   * cannot answer "which act did this", so a chart's provenance would have had
   * to re-derive it by walking the log a second time.
   */
  private readonly activeEncodingCommits = new Map<string, Record<string, string>>();
  /** Layer 4: the `link` edits at the cursor, one per edge id (folded by rebuildFold like the encodings). */
  private readonly activeLinks = new Map<string, LinkDecl>();
  /** R4 — edge id → the commit that landed the live edit of that edge (the {@link activeLinks} twin). */
  private readonly activeLinkCommits = new Map<string, string>();
  /** Layer 4 offers: when true, a select/filter must name a current asOf (the act door enforces what whats_here served). */
  private readonly requireOffer: boolean;
  /** Layer 4 `onClear`: each view whose last selection was CLEARED, with what it was, the clearing commit and the landing one — a target edge's policy reads it. */
  private readonly clearedFilters = new Map<string, { readonly clause: PredicateClause; readonly clearedBy: string; readonly landedBy: string }>();
  /**
   * A CLAUSE TRAVELS A RELATION — the landing commit of a selection → what the
   * engine said about its rows ({@link TravelRecord}). Written once per landed
   * selection (the three probe doors, before the commit is written, so the
   * log's cursor and the sets move together; a replay, for every selection the
   * log landed — {@link foldEveryLanding}) and folded again where the rows
   * moved ({@link retravelStale}); never cleared — a record is keyed like a
   * commit and read back by a seek exactly as the log is, so the synchronous
   * fold (`rebuildFold`, `clausesFor`, `why()`) needs no engine. The LIVE sets
   * are DERIVED from the records of the live commits at the cursor
   * ({@link travelledSets}): a clear drops the commit from the fold, and the
   * sets go with it; a `leave` edge keeps them under `ClearedSelection.landedBy`.
   */
  private readonly travelledByCommit = new Map<string, TravelRecord>();
  private readonly position: PositionJudgement;
  /** `views[].rowCount`, kept for one position (`./rowCount.ts`). */
  private readonly rowCounts = new RowCounts();
  private readonly countReads: RowCountReads = {
    key: () => this.positionKey(),
    clausesFor: (viewId) => this.clausesFor(viewId),
    columnsOf: (table) => this.effectiveColumnsOf(table),
    reach: (viewId, columnsOf) => this.viewClauses({ viewId }, columnsOf),
    count: (reach) => this.ask(reach.table, reach.provider, reach.filters, { mode: 'count' }),
    versionOf: (table) => this.sourceVersion(table),
    hostTables: () => this.runtime.hostTables,
    judged: (reach) => this.position.unreadBy(reach.table, reach.clauses).length === 0,
  };
  /** What `activeSelections[].keeps` asks (`./selectionKeeps.ts`): the session's one count, over the table each address draws, judged at this position. */
  private readonly keepsPort: KeepsPort = {
    tableOf: (viewId) => this.tableFor(viewId),
    unread: (table) => this.position.unreadBy(table, [])[0]?.reason,
    count: (table, clauses) => this.selectedCount(table, clauses),
  };
  /** The travelled sets at the last position read, under the key of everything they depend on ({@link travelledSets}, `./travelPosition.ts`). */
  private travelMemo: { readonly key: string; readonly sets: TravelledSets } | undefined;
  /** Every {@link travelledByCommit} write and every fold rebuild, counted: one input of that key ({@link noteTravel}). */
  private travelWrites = 0;
  /** layout scope → its current prop→value arrangement map (the LY-1 layout fold — see LAYOUT_SOURCE_META). */
  private readonly activeLayouts = new Map<string, Record<string, string>>();
  /** R4 — layout scope → prop → the commit that landed the live arrangement (the {@link activeLayouts} twin). */
  private readonly activeLayoutCommits = new Map<string, Record<string, string>>();
  /** The prose plane's fold: viewId → slot → record, seeded from the def, overridden by `describe` commits (null = the def's words again). */
  private readonly activeProse = new Map<string, Map<ProseSlot, ProseRecord>>();
  /** The proposal lane's fold: viewId → slot → the latest proposal (with the proposing commit's id). */
  private readonly activeProposals = new Map<string, Map<ProseSlot, ProseProposal & { readonly proposal: string }>>();
  /** The reader of claims (`./claims/`): derives each ref's `check` at a read, with its own bounded cache of counts. */
  private readonly claimChecker = new ClaimChecker();
  /**
   * The SLOT a derived column landed in → its producing analysis provenance
   * (L6 `why({kind:'column'})`). Keyed by slot, not by name: two branches
   * computing `risk` are two acts with two answers.
   */
  private readonly whyByColumn = new Map<string, WhyProvenance>();
  /** Logical column name → every slot this session landed it in, oldest first — see {@link slotForColumn}. */
  private readonly whyColumnSlots = new Map<string, string[]>();
  /**
   * analysisId → EVERY invocation this session ran, oldest first (L6
   * `why({kind:'hypothesis'})`). A list rather than a last-wins slot, for the
   * same reason {@link whyByColumn} is keyed by slot: two branches running
   * `clustering` are two acts with two answers, and the name alone is not one
   * of them — {@link provenanceForAnalysis} picks the one the position means.
   */
  private readonly whyByAnalysisId = new Map<string, WhyProvenance[]>();
  private readonly fdrStepper: FdrStepper;
  private readonly _ledger: FdrStep[] = [];
  /** RP-3: agent-authored charts registered this session, in proposal order (chartId → view). */
  private readonly _charts = new Map<string, ChartView>();
  private readonly initialWealth: number;

  /** The ACTIVE branch head — tip of the lineage linear commits extend. Moves only on a landed act. */
  private _head: string | null = null;
  /** The read-only navigation cursor — the parent the next act commits from. `seek`/`fork` move it. */
  private _cursor: string | null = null;
  /**
   * BR-1 named refs + HEAD, beside the log (never in it): act-at-tip advances
   * the ref, act-while-detached auto-creates a cause-slugged one; every
   * create/advance/switch/rename is journaled as a ref-event.
   */
  private refs = new BranchRefs();
  get [bookmarkCounter](): number { return this.runtime.bookmarks.minted; }
  get [commitCounter](): number { return this.runtime.commitIds.minted; }
  get [savedCounter](): number { return this.runtime.saved.minted; }
  [restoreCommitCounter](floor: number): void {
    if (!Number.isSafeInteger(floor) || floor < this.runtime.commitIds.minted || floor >= Number.MAX_SAFE_INTEGER) {
      throw new Error('checkpoint commit allocation counter is unavailable');
    }
    this.runtime.commitIds.minted = floor;
  }
  [hydrateNavigation](refs: BranchRefs, head: string | null, cursor: string | null, bookmarkFloor: number): void {
    this.runtime.bookmarks.minted = Math.max(this.runtime.bookmarks.minted, bookmarkFloor);
    this.refs = refs;
    this._head = head;
    this._cursor = cursor;
    this.rebuildFold(cursor);
  }
  private testClock = 0;
  private _currentView: string | null = null;

  constructor(runtime: DashboardRuntime, opts: SessionOptions = {}) {
    // WHY here and not a field initializer: the port is chosen by the host that runs the engine,
    // once, at session birth — a Mosaic host hands in `mosaicSelection()`, everyone else gets the built-in
    const log = new CauseSelectionSession(opts.selection);
    this.log = log;
    this.requireOffer = opts.requireOffer === true;
    this.runtime = runtime;
    // minted from the DASHBOARD's counter, like a commit id: `sess1`, `sess2`, …
    runtime.sessionIds.minted += 1;
    this.id = `${SESSION_ID_PREFIX}${runtime.sessionIds.minted}`;
    this.revision = runtime.revision;
    this.defaultActor = opts.as ?? 'agent';
    this.actorStatedBySession = opts.as !== undefined;
    this.defaultTable = opts.defaultTable ?? runtime.defaultTable;
    this.position = new PositionJudgement(runtime, this.defaultTable, {
      pastCursor: () => this._cursor === this._head ? null : this._cursor,
      recordAt: (id) => this.recordAt(id),
      tableFor: (viewId) => this.tableFor(viewId),
      clausesFor: (viewId) => this.clausesFor(viewId),
      landedParentOf: (table) => this.derivedTablesAt().get(table)?.of ?? this.filledTablesAt().get(table)?.of,
    });
    registerWalkSession(this, log, viewId => this.activeFilters.get(viewId)?.kind === 'neighbourhood' ? this.activeFilterCommits.get(viewId) : undefined);
    registerPointSession(this, () => {
      const ref = this.refs.currentBranch();
      const commitId = this._cursor;
      return ref !== null && commitId !== null && this._head === commitId && this.refs.tipOf(ref) === commitId
        ? { ref, commitId } : undefined;
    });
    // every commit says which data it was true of: the version EVERY sourced table's source vouched for at that
    // moment, the default table first — a count at a position reads its view's table AND the table of every clause
    // that travelled a relation into it, so each of them must be checkable there (`./positionRows.ts`)
    this.log.stampData = () => {
      const tables = [this.defaultTable, ...Object.keys(this.runtime.sources).filter((t) => t !== this.defaultTable)];
      const stamp = Object.fromEntries(tables.flatMap((t) => { const info = this.runtime.sources[t]; return info === undefined ? [] : [[t, info.version]]; }));
      return Object.keys(stamp).length === 0 ? undefined : stamp;
    };
    // …and EVERY declared resource's version, which is the honest narrowing here and not a
    // wider one: `stampData` can name the default table because a selection acts on a table,
    // and nothing in this version binds a resource to a view — a renderer is OFFERED the bytes
    // on its mount handshake, and the library is never told which one it drew. So the commit
    // says what the dashboard HELD, which is what a reader needs to know went stale. Narrowing
    // it would take a declared binding, which is not in this version (src/source/README.md).
    this.log.stampResources = () => resourceVersionsOf(this.runtime.resources);
    // …and the EXTENT the commit was true of, when the default table's source declared
    // `arrival: 'growing'` (`../source/types.ts` · SOURCE_ARRIVALS). Narrowed to the same
    // one table `stampData` names, for the same reason — a selection acts on a table. The
    // number is that source's row count AT THIS MOMENT; the source row moves to the next
    // count when a second reading lands, and this stamp does not, which is the whole point
    // of recording it (`../log/log.ts` · CommitRecord.extents).
    this.log.stampExtents = () => {
      const info = this.runtime.sources[this.defaultTable];
      return info?.arrival === 'growing' ? { [this.defaultTable]: info.rows } : undefined;
    };
    // The commit's one OUTBOUND step — pushing the clause onto the selection
    // port, which emits to whatever a host attached — must not be able to
    // fail an act that already landed. The log rethrows when nobody is
    // listening; the session listens, and files the honest gap instead (R14).
    this.log.onSelectionUpdateFailed = (error, record) => {
      this.gapLedger.file('effect-failed', 'commit', `commit ${record.id} landed, but the live selection for view "${record.viewId}" threw while taking it: ${messageOf(error)}`, record.id);
    };
    this.fdrStepper = runtime.makeFdrStepper();
    // Initial alpha-wealth W0 for the summary before any test lands.
    const fdr = runtime.def.fdr;
    this.initialWealth =
      fdr?.w0 ?? (runtime.fdrProcedure === 'LORD++' ? runtime.fdrAlpha / 2 : runtime.fdrAlpha);
    // Seed the encoding fold at its root (cursor === null → an empty branch
    // path, so this only applies each declared view's `initial` map — no
    // filter/commit state exists yet to touch).
    this.rebuildFold(this._cursor);
  }

  get head(): string | null {
    return this._head;
  }

  // ── time travel: cursor / seek / branch-on-act (R8, Phase A) ─────────────────
  cursor(): string | null {
    return this._cursor;
  }

  /**
   * Advance BOTH pointers to a freshly-landed commit. After any act the active
   * branch tip and the cursor coincide: a branch-on-act (an act from a past
   * cursor) makes the new sibling lineage the active branch (R8 ruling — "the
   * active branch becomes the new lineage"). BR-1: the commit is also routed
   * through the refs — act-at-tip advances the current ref; act-while-detached
   * auto-creates a NAMED ref (today's branch-on-act, now named) — journaled.
   */
  private landed(record: CommitRecord): void { this.#landRecord(record); }

  #landRecord(record: CommitRecord, operation?: UndoOperation): void {
    // Ref routing reads its own HEAD, not these pointers. The assignments in
    // finally keep an already-landed record visible even if routing fails;
    // the owning publication scope then repairs the current fold and reports
    // the failure before attempting its outward effects.
    let routed: ReturnType<BranchRefs['noteCommit']> | undefined;
    const attached = operation && this._head === this._cursor && this._cursor === record.parent ? this.refs.currentBranch() : null;
    const undo = prepareUndoLanding(this, record, operation, attached, attached === null ? undefined : this.refs.tipOf(attached));
    try {
      routed = this.refs.noteCommit(record);
    } finally {
      // The record is already immutable history even if ref routing fails.
      // Failure finalization folds this current head before announcing it.
      this._head = this._cursor = record.id;
      const proved = undo && routed?.name === undo.ref && this.refs.currentBranch() === undo.ref && this.refs.tipOf(undo.ref) === record.id;
      recordLanding(this, record, routed && !routed.created, operation, proved ? undo : undefined);
    }
  }

  /** One owner/finally rule for every semantic door, including async replay. */
  private withPublication<T>(op: GapOp, operation: (publication: PublicationScope) => T, restoreHead = false): T {
    // the position this invocation opens at is the one its reads are of (`heldGuard`)
    const publication = new PublicationScope(this.log, this._cursor);
    return publication.run(() => operation(publication), [
      (failure) => {
        if (failure !== undefined && publication.hasRecords) {
          this.gapLedger.file('effect-failed', op, `commit ${publication.lastRecord!.id} landed, but completing the invocation threw: ${messageOf(failure.error)}`, publication.lastRecord!.id);
        }
      },
      (failure) => {
        if (publication.hasRecords && (failure !== undefined || restoreHead)) {
          // Replay owns its temporary walk; an ordinary background act does
          // not own a human's later choice to seek somewhere else.
          if (restoreHead) this.seekTo(this._head!);
          else this.rebuildFold(this._cursor);
        }
      },
    ], (cleanupError) => {
      this.gapLedger.file('effect-failed', op, `commit ${publication.lastRecord!.id} landed, but finalizing its publication also threw: ${messageOf(cleanupError)}`, publication.lastRecord!.id);
    });
  }

  /**
   * Tell a mounted view its clause changed — an OUTBOUND effect, never part of
   * the act (R3 inbound render).
   *
   * An adapter is third-party code. It used to be called bare, at the end of
   * the dispatch: an adapter that threw took the whole dispatch down AFTER the
   * commit had landed and the active filters had moved, so the caller was told
   * the act failed when it had, in fact, entirely happened — and the rail, the
   * fold and the log all disagreed with the exception the caller saw.
   *
   * So it is outside the transaction now, and its failure is a typed gap (R14)
   * naming the act, the view, and what the adapter said. The act stands. A
   * dashboard whose chart failed to redraw is a dashboard with a stale picture
   * on it; a dashboard that swallowed the commit would be one whose picture is
   * not derived from the trace at all.
   */
  private notifyAdapter(viewId: string, clause: CauseClause, verb: DispatchVerb, commitId: string): void {
    const adapter = this.adapters.get(viewId);
    if (adapter?.applyClause === undefined) return;
    try {
      adapter.applyClause(clause);
    } catch (error) {
      this.gapLedger.file('effect-failed', verb, `commit ${commitId} landed, but the mounted adapter for view "${viewId}" threw while re-rendering it: ${messageOf(error)}`, viewId);
    }
  }

  /** Move the cursor + rebuild the fold at `commitId` (no head change, no validation — callers pre-validate). */
  private seekTo(commitId: string): void {
    this._cursor = commitId;
    this.rebuildFold(commitId);
  }

  seek(commitId: string, actor?: Actor, opts: { readonly agentCall?: AgentCallIdentity } = {}): SeekResult {
    const identity = parseAgentCall(opts.agentCall, { optional: true });
    if (!identity.ok) return this.lifecycleGap('seek', identity.detail, commitId, actor);
    const result = seekMove(this, this.refs, this._cursor, commitId, actor, id => this.seekTo(id), identity.identity);
    return result.ok ? result : this.lifecycleGap('seek', `no commit "${commitId}" to seek to`, commitId, actor);
  }

  /** One refusal shape for every arm of {@link replay}'s judge — filed, then handed back. */
  private replayRefusal(detail: string): { ok: false; gap: GapRow } {
    return { ok: false, gap: this.gapLedger.file('guard-failed', 'replay', detail) };
  }

  /**
   * What a {@link replay} must RE-PERFORM for one record, judged before
   * anything moves: the table its act read, or the sentence saying why the act
   * cannot be performed again. `undefined` when there is nothing to
   * re-perform, which is almost every record.
   *
   * **A commit records enough of an act to perform it again, or it is not a
   * record of the act.** Only one kind of act needs re-performing — an analysis
   * that WRITES A COLUMN, because a column's values are the one thing no log
   * carries (`../data/README.md`) — and the one thing such a re-performance
   * needs is the table the analysis read. So that is what the record carries
   * ({@link AnalysisAct}) and what this reads back — on BOTH lanes, since a
   * `kind:'test'` analysis's `pValue` slot carries the same act plus its p
   * (`TestAct`). One question, asked once, of every record that has an answer.
   *
   * An analysis this session does not declare is NOT unperformable, and that
   * distinction is the whole line: nothing will be re-performed wrongly,
   * because nothing will be attempted at all. The replay lands the record and
   * files a gap, and the honest consequence — `needs-column` on a later read —
   * is visible. An act that WOULD be attempted, over rows nobody can name, is
   * the opposite: it would land real numbers under real provenance and look
   * exactly like a correct answer.
   */
  private actToReperform(record: CommitRecord): { readonly table?: string; readonly module?: RegisteredAnalysis; readonly aggregate?: AggregateDecl } | { readonly unperformable: string } | undefined {
    if (!record.viewId.startsWith(ANALYSIS_VIEW_PREFIX)) return undefined;
    const analysisId = record.viewId.slice(ANALYSIS_VIEW_PREFIX.length);
    const carried = analysisActOf(record.value)?.def;
    // AN ACT MAY BRING ITS OWN DECLARATION. A builtin record is data, so it
    // rides on the commit and the analysis can be rebuilt from the log alone —
    // which is what makes a formula somebody typed into the desk, or a whole
    // dashboard a person made in the wizard, replayable with nothing registered
    // on this session first. Built here, in the judge, and REGISTERED only in
    // the apply phase: `registerAnalysisSlot` returns a value and touches
    // nothing, so a record that cannot be built refuses the replay with the
    // library's own sentence and the session exactly as it was.
    let module: RegisteredAnalysis | undefined;
    if (carried !== undefined) {
      try {
        // THIS dashboard's relations and absence vocabularies, never the log's:
        // both are declared, not recorded, so a replayed `bringOver` follows the
        // joins the session it is landing in permits — and follows none where
        // none are declared — and a replayed derived column keeps the silence
        // this dashboard declares rather than one a log could have carried in.
        module = registerAnalysisSlot(analysisId, carried, this.builtinContext());
      } catch (error) {
        return { unperformable: `analysis "${analysisId}" carries a declaration this library cannot build: ${messageOf(error)}` };
      }
    }
    const analysis = module ?? this.analysis(analysisId);
    // An analysis that left NOTHING outside the log has nothing to re-perform — but a declaration the log
    // carries is still handed back, so the apply phase REGISTERS it: the log does declare it, and a gap
    // saying this session does not would be false twice over (it is declared, and it wrote nothing).
    // Two channels leave something outside: a COLUMN on the table it read, and a TABLE beside it. The
    // rest — a statistic, a fit, a geometry — are wholly in their own answer.
    if (analysis === undefined || !this.landsOutsideTheLog(analysis)) return module !== undefined ? { module } : undefined;
    const act = analysisActOf(record.value);
    if (act === undefined) {
      // Both lanes carry the act now — the `__analysis__` one and the `pValue`
      // one — so this is reached only by a record this library did not write:
      // a foreign log, or a hand-built one. Refusing says so; guessing would
      // land real numbers under real provenance and look correct.
      return { unperformable: `analysis "${analysisId}" writes ${analysis.def.produces === 'columns' ? 'columns' : 'a table'}, and the record does not say which table it read` };
    }
    if (!this.runtime.tables.includes(act.table)) {
      return { unperformable: `analysis "${analysisId}" read table "${act.table}", which this dashboard does not declare — the tables are ${this.runtime.tables.join(', ')}` };
    }
    const aggregate = this.aggregateOf(analysis);
    return { table: act.table, ...(module !== undefined ? { module } : {}), ...(aggregate !== undefined ? { aggregate } : {}) };
  }

  /**
   * Does this analysis leave anything OUTSIDE the log for a replay to rebuild?
   *
   * Two channels do. A COLUMN lands on the table it read. A TABLE lands beside
   * it — through either of the two doors a computed table has. Under an
   * AGGREGATE declaration riding on the act, because the slot, the key and the
   * relation back to the parent are all minted from that record and from
   * nothing else. Or into a DECLARED table the def says this act fills
   * (`../def/actFilled.ts`), where none of those are minted and the rows are
   * the whole landing. Everything else — a statistic, a fit, a geometry — is
   * wholly inside its own answer, and re-running it would spend the walk's time
   * to arrive back where the log already is.
   *
   * The rows are on neither record, which is what makes both replayable at all:
   * they are recomputed from the declaration over the parent as it stands.
   */
  private landsOutsideTheLog(analysis: RegisteredAnalysis): boolean {
    if (analysis.def.produces === 'columns') return true;
    if (analysis.def.produces !== 'table') return false;
    return this.aggregateOf(analysis) !== undefined || tableFilledBy(this.runtime.def, analysis.id) !== undefined;
  }

  async replay(log: readonly CommitRecord[] | string): Promise<ReplayResult> {
    // ── JUDGE — all of it, while nothing has moved ────────────────────────────
    // This session's own state first: it is the one refusal that does not
    // depend on the payload at all, so a caller replaying into a used session
    // reads why rather than reading about their log.
    if (this.log.records.length > 0) {
      return this.replayRefusal(
        `this session already holds ${this.log.records.length} commit${this.log.records.length === 1 ? '' : 's'} — a replay is a beginning, not a merge; open a fresh session and replay into that`,
      );
    }
    let payload: unknown = log;
    if (typeof log === 'string') {
      try {
        payload = JSON.parse(log);
      } catch (error) {
        return this.replayRefusal(`the log is not JSON: ${messageOf(error)}`);
      }
    }
    // The door back in (`../log/README.md`, Law 1 ③): shape, duplicate ids,
    // every parent present, no cycles — stopping at the FIRST bad record, so
    // the sentence names one commit rather than a wall of text.
    const parsed = parseCommitLog(payload);
    if (!parsed.ok) return this.replayRefusal(parsed.problems.join('; '));
    const records = parsed.records;

    // A DRY RUN is the rest of the judge. Landing a record can still throw for
    // reasons no parser judges — a `clientViewIds` naming a view no earlier
    // commit registered, two commits claiming one viewId with different actor
    // metadata, a value the selection port refuses to mint — and the apply
    // phase MAY NOT FAIL PARTWAY (`./README.md`, law 1) with no rollback
    // anywhere. So every clause is built once against a scratch log that starts
    // exactly as empty as ours, and only then for real. It costs a second pass;
    // enumerating those throws instead would cost a copy of L1's rules that
    // drifts the day one of them changes.
    const inputs = records.map(replayInput);
    // WHY the scratch stays on the built-in whatever port the session holds: both ports give one
    // verdict per spec (the shared judge, pinned by the adapter's parity tests), and a dry run
    // must never touch the live engine
    const scratch = new CauseSelectionSession();
    /** commit id → the table its act read, and the module ITS commit declared, for exactly the acts this replay must re-perform. */
    const acts = new Map<string, { readonly table: string; readonly module?: RegisteredAnalysis; readonly aggregate?: AggregateDecl }>();
    /** analysis id → the module its own commit declared, for the acts that brought one. */
    const declared: { readonly module: RegisteredAnalysis; readonly commitId: string; readonly adopts: boolean }[] = [];
    // WHAT THE LOG SAYS ABOUT NAMES is read from the log, not judged again (`./names/replay.ts`): only
    // an `adopts` or a `supersedes` the log itself contradicts refuses the replay
    const replayNames = new ReplayNames(this.analysisIds().map((id) => ({ id, record: this.analysis(id)!.record, agent: isAgentDeclarer(this.analysisDeclaredBy(id)) })));
    for (const [index, rec] of records.entries()) {
      const input = inputs[index]!;
      try {
        scratch.commit(input);
      } catch (error) {
        return this.replayRefusal(`commit #${index} "${input.id}" cannot be landed: ${messageOf(error)}`);
      }
      // AND every act this replay will have to RE-PERFORM must be performable,
      // judged here with the rest of the judge and never after landing. A gap
      // would be too late: the session would be left holding an act it could
      // not do — which is the shape of defect this door exists to remove.
      const act = this.actToReperform(rec);
      if (act !== undefined && 'unperformable' in act) {
        return this.replayRefusal(`commit #${index} "${rec.id}" cannot be re-performed: ${act.unperformable}`);
      }
      if (rec.viewId.startsWith(ANALYSIS_VIEW_PREFIX)) {
        const value = rec.value as { readonly adopts?: unknown; readonly supersedes?: unknown } | null | undefined;
        const named = replayNames.step({
          commitId: rec.id,
          parent: rec.parent,
          analysisId: rec.viewId.slice(ANALYSIS_VIEW_PREFIX.length),
          actor: rec.cause.requestedBy,
          record: act?.module?.record,
          adopts: value?.adopts,
          supersedes: value?.supersedes,
        });
        if (named !== undefined) return this.replayRefusal(`commit #${index} "${rec.id}" ${named}`);
      } else replayNames.pass(rec.id, rec.parent);
      if (act === undefined) continue;
      // WHY the module rides beside the table: an id declared twice on one log is
      // two acts with two declarations, and each is re-performed with ITS OWN —
      // a re-performance that read the tip's registration would rebuild the
      // earlier act's column from the later formula, under the earlier
      // provenance, and look exactly like a correct answer.
      if (act.table !== undefined) acts.set(rec.id, { table: act.table, ...(act.module !== undefined ? { module: act.module } : {}), ...(act.aggregate !== undefined ? { aggregate: act.aggregate } : {}) });
      // A later act declaring the same id supersedes an earlier one AT THE TIP,
      // exactly as a re-registration does on a walk — the log is read in order,
      // so the last word is the last word for what this session declares.
      if (act.module !== undefined) declared.push({ module: act.module, commitId: rec.id, adopts: analysisActOf(rec.value)?.adopts === true });
    }
    const gapsBefore = this.gapLedger.size;

    const completed = await this.withPublication('replay', async (publication) => {
      // ── APPLY — assignment only; the dry run proved none of it can throw ──────
      // A number a landed record already names is spent, exactly as it is for a
      // restored bookmark (`../log/README.md`, Law 2): without this a fresh
      // dashboard would happily mint `s3` again and the replayed `s3` would start
      // meaning two acts.
      raiseMinted(COMMIT_ID_PREFIX, records.map((r) => r.id), this.runtime.commitIds);
      // A replay STAMPS NOTHING. `stampData` says which data version an act was
      // true of at the moment it happened; a record that carries one replays it
      // verbatim, and a record that carries none never made that claim — writing
      // today's version onto it would be the replay inventing provenance.
      // …nor today's EXTENT: a record that holds none was true of no extent it can be read at.
      const [stamp, stampExtents] = [this.log.stampData, this.log.stampExtents];
      this.log.stampData = this.log.stampExtents = undefined;
      try {
        for (const input of inputs) {
          const { record } = publication.commit(input);
          this.landed(record);
        }
      } finally {
        [this.log.stampData, this.log.stampExtents] = [stamp, stampExtents];
      }
      // Every analysis a record declared FOR ITSELF, registered before anything is
      // re-performed — assignment only, over modules the judge already built. A
      // log holding record-declared analyses therefore needs nothing registered
      // on this session first; one holding module-declared ones still does, and
      // says so in the gap below.
      // in log order, by the same rule a live act's commit follows (`adoptDeclaration`)
      for (const { module, commitId, adopts } of declared) this.adoptDeclaration(module.id, module, commitId, adopts);
      // THE ERROR BUDGET COMES WITH THE LOG. Every test the log holds was made,
      // and each one spent budget where it was made. No test is run again here
      // and nothing new is spent: the recorded results are fed through this
      // session's stepper in the order they arrived, so the session, in the
      // dashboard that made the log, stands where the one that made it stood. It used to start at the full budget
      // instead, which meant saving and replaying handed out a fresh one — the
      // one thing an online error budget must never do.
      // (After the registrations above: a carried row is named by its analysis's
      // own declaration, exactly as the row the walk wrote was.)
      const carried = this.carryErrorBudget(records);
      // Where `landed` left both pointers — the same place a walk of these acts
      // would have ended, and where the fold is rebuilt once the acts below have
      // been re-performed at their own positions.

      // ── OUTBOUND — re-performing an act reaches code this library does not own ─
      // The log is the record of ACTS. A derived column's VALUES are not on it —
      // they live in the provider store (`../data/README.md`) — so a replay
      // re-performs the acts it can and says so about the ones it cannot.
      let reran = 0;
      const rewritten: RewrittenPlacement[] = [];
      for (const rec of records) {
        if (!rec.viewId.startsWith(ANALYSIS_VIEW_PREFIX)) continue;
        const analysisId = rec.viewId.slice(ANALYSIS_VIEW_PREFIX.length);
        const analysis = this.analysis(analysisId);
        if (analysis === undefined) {
          // Honest, not silent: a column this act made is simply not here, so a
          // later read answers `needs-column` — and this line is why.
          this.gapLedger.file('needs-analysis-kind', 'replay', `commit ${rec.id} ran analysis "${analysisId}", which this session does not declare — any column it wrote could not be rebuilt; declare it and replay again`, analysisId);
          continue;
        }
        // `acts` holds exactly the records the judge accepted as re-performable,
        // with the table each one read — so the rule for "does anything of this
        // act live outside the log?" is asked once, in `actToReperform`, and
        // never restated here. Every other channel — a statistic, a fit, a
        // summary table — leaves nothing outside the log, so it is not in the map
        // and is not re-run. (No `sink` is passed either: a re-performance is not
        // a new test. The budget each test spent was carried from the log above,
        // once; stepping again here would charge for it twice.)
        const act = acts.get(rec.id);
        if (act === undefined) continue;
        // …and with the declaration ITS OWN commit carried, when it carried one:
        // the registered module is the tip's word, and this act may predate it.
        const performing = act.module ?? analysis;
        // The act is re-performed AT ITS OWN POSITION: which `risk` an analysis
        // could read is a question about the cursor (law 5), and running them all
        // at the tip would answer it with columns the act never saw.
        this.seekTo(rec.id);
        // …and over THE TABLE IT READ, off the record itself, never assumed.
        // …with the tables it reads BESIDE that one, read the same way at the same
        // position: the ONE input path serves both doors, so a replayed act sees
        // the rows its original saw. No permission is re-judged here — the act
        // already happened, and a replay re-performs it rather than re-deciding it.
        // …under the rule its OWN channel reads by: a columns act runs over the whole
        // table (its values must align to the row order), and every other channel —
        // an aggregate's table among them — over the selection folded HERE. Reading a
        // table act whole would rebuild it from rows the act never folded in.
        const input = await this.resolveAnalysisInput(performing.def.produces === 'columns', act.table, performing.def.reads ?? [], performing.def.requiresCompleteInput);
        if ('rejected' in input) {
          this.gapLedger.file('needs-backend-data', 'replay', `commit ${rec.id} ran analysis "${analysisId}", but its input could not be read back: ${input.rejected}`, analysisId);
          continue;
        }
        let run: Awaited<ReturnType<typeof performing.run>>;
        try {
          run = await performing.run(input.rows, { related: input.related });
        } catch (error) {
          this.gapLedger.file('effect-failed', 'replay', `commit ${rec.id} ran analysis "${analysisId}", but re-running it threw: ${messageOf(error)}`, analysisId);
          continue;
        }
        const output = run.result.ok ? run.result.output : undefined;
        if (output === undefined) {
          this.gapLedger.file('guard-failed', 'replay', `commit ${rec.id} ran analysis "${analysisId}", but re-running it found no honest answer on this data — what it landed could not be rebuilt`, analysisId);
          continue;
        }
        // The SAME two owners the walk lands through, at the replayed commit's own
        // id — so a column goes back into the slot it had, and a table is cut into
        // the slot it had, with the key and the relation minted from the record again.
        let slots: ReadonlyMap<string, string> = EMPTY_SLOTS;
        if (output.as === 'columns') {
          // placed the way the act placed them: by row key when it ran over another table, refused when it cannot be —
          // and CHECKED against what the record says the act did (`./rowPlacement.ts` · `placementDisagreement`)
          const pending = this.placementFor(analysisId, act.table, input.rows, output, false);
          const recorded = analysisActOf(rec.value);
          const disagrees = placementDisagreement(rec.id, analysisId, act.table, recorded, output.table === act.table ? undefined : output.table);
          if (disagrees !== undefined) {
            this.gapLedger.file('guard-failed', 'replay', disagrees, analysisId);
            continue;
          }
          const placing = pending instanceof Promise ? await pending : pending;
          if (placing !== undefined && !('place' in placing)) {
            this.gapLedger.file('guard-failed', 'replay', `commit ${rec.id} ran analysis "${analysisId}", but its values could not be placed again: ${'refusal' in placing ? placing.refusal : placing.rejected}`, analysisId);
            continue;
          }
          const written = await this.writeColumns(analysisId, output, run.snapshot, rec.id, 'replay', undefined, false, placing);
          slots = written.slots;
          // a placement the record did not say (a log written before the record said one), or one whose counts moved, is reported
          // beside the answer (`ReplayResult.placements`) only once its values HAVE landed — a refused write is a gap, and only a gap
          const differs = placing === undefined || written.materialized.length === 0 ? undefined : rewrittenPlacement(rec.id, analysisId, act.table, recorded, placing.placement);
          if (differs !== undefined) rewritten.push(differs);
        } else if (output.as === 'table' && act.aggregate !== undefined) {
          this.writeTable(analysisId, output, act.aggregate, act.table, rec.id, 'replay');
        } else if (output.as === 'table' && tableFilledBy(this.runtime.def, analysisId) !== undefined) {
          // …and the other door's table goes back into the DECLARED table the def says this act
          // fills, at the replayed commit's own id — so the fill lands in the slot it had. The
          // declaration is read from THIS dashboard's def and never from the log, for the reason a
          // replayed `bringOver` follows this session's relations: which table an act fills is
          // declared, not recorded.
          this.writeFilledTable(analysisId, output, tableFilledBy(this.runtime.def, analysisId)!, act.table, rec.id, 'replay');
        } else {
          // The act was accepted as one that lands something, and it landed something
          // else — a module whose declared channel and its answer disagree. Named, not
          // guessed at: guessing would put real values under real provenance.
          this.gapLedger.file('guard-failed', 'replay', `commit ${rec.id} ran analysis "${analysisId}", but re-running it produced ${output.as === 'table' ? 'a table no declaration on the commit could cut' : `a ${output.as}`} — what it landed could not be rebuilt`, analysisId);
          continue;
        }
        // `why({kind:'column'})` answers about the act, and the act is the
        // replayed commit — so the provenance is rebuilt beside the values.
        // A columns transform reads the whole table, never the selection, so its
        // input-selection set holds only what shaped a RELATED table — empty for
        // the one-table acts, exactly as `declareAnalysis` records it.
        const prov: WhyProvenance = {
          analysisId,
          declaringCommitId: rec.id,
          inputSelectionCommitIds: this.relatedSelectionCommitIds(input.related),
          ...(run.snapshot ? { snapshot: run.snapshot } : {}),
          ...(rec.correlationId !== undefined ? { correlationId: rec.correlationId } : {}),
          // the ledger row this test was carried into, so `why().fdr` answers on a replay as it does on a walk
          ...(carried.steps.has(rec.id) ? { fdrStep: carried.steps.get(rec.id)! } : {}),
        };
        this.noteColumnProvenance(slots, prov);
        // …and the hypothesis channel beside it, on the same rule the walk uses:
        // a declared test is answerable by `why({kind:'hypothesis'})` whichever
        // channel it produced on.
        if (performing.kind === 'test') this.noteAnalysisProvenance(analysisId, prov);
        reran += 1;
      }
      await this.foldEveryLanding(records); // after the re-performances: a clause may name a column one of them wrote
      // The invocation's finally restores the CURRENT head before any listener
      // runs, even if a re-performance exits while visiting an earlier record.
      return { reran, tests: { carried: carried.steps.size, unreadable: carried.unreadable, rejudged: carried.rejudged, unchecked: carried.unchecked }, placements: { rewritten } };
    }, true);

    // Publication has attempted its effects before these reads, so observer
    // failures are included; a later overview failure cannot strand records.
    const filed = this.gapLedger.size - gapsBefore;
    const overview = await this.overview();
    return { ok: true, landed: records.length, reran: completed.reran, tests: completed.tests, placements: completed.placements, filed, overview };
  }

  /**
   * The name a carried ledger row goes under: the one the lane's own writer
   * used when the test was made. An analysis names its hypothesis by its
   * module's declared id (`def.id`), which the log does not repeat, so it is
   * read from the analysis this session declares under the act's id — and is
   * the act's id itself when the session declares none. A chart claim is named
   * by its correlation id, or its own. A test nobody can read has only its commit.
   */
  private carriedHypothesisId(test: LoggedTest): string {
    if (test.act === undefined) return test.correlationId ?? test.commitId;
    if (test.viewId.startsWith(CHART_VIEW_PREFIX)) return test.correlationId ?? test.act.id;
    return this.analysis(test.act.id)?.def.id ?? test.act.id;
  }

  /**
   * Feed the tests a log holds through this session's stepper, in arrival
   * order, and write the ledger rows. Called once, by `replay`, on a session
   * that holds nothing yet.
   *
   * The rows are COMPUTED HERE, by this session's procedure and settings, from
   * the recorded p-values, because this session's procedure is the one that
   * goes on judging. Each is then CHECKED against the row the test recorded
   * for itself (`TestAct.ledgerRow`): a row that differs is returned in
   * `rejudged` with both rows, and a readable test with no recorded row in
   * `unchecked`. Replayed whole into the dashboard that made it, both are empty.
   *
   * A test whose record cannot be read still happened and still spent budget.
   * Its p-value is unknown, so it is entered at p = 1: it costs what a test
   * costs and can never be a discovery — the rule an untested chart claim
   * enters on. Under LORD++ that is the cautious side: raising a p-value can
   * never add a discovery or loosen a later threshold. Under alpha-investing
   * it is NOT guaranteed cautious (that procedure's wealth is not monotone in
   * the p-values), and no fixed value would be. It is returned in `unreadable`
   * so the caller can say so.
   */
  private carryErrorBudget(records: readonly CommitRecord[]): Omit<ReplayedTests, 'carried'> & { readonly steps: Map<string, FdrStep> } {
    const steps = new Map<string, FdrStep>();
    const unreadable: UnreadableTest[] = [];
    const rejudged: RejudgedTest[] = [];
    const unchecked: string[] = [];
    for (const test of loggedTests(records)) {
      const recorded = test.act?.ledgerRow;
      // the row's own name when it has one: it is the name the test was entered under
      const hypothesisId = recorded?.hypothesisId ?? this.carriedHypothesisId(test);
      if (test.unreadable !== undefined) unreadable.push({ commitId: test.commitId, reason: test.unreadable });
      const step = deepFreeze(
        this.fdrStepper.step({
          hypothesisId,
          pValue: test.act?.pValue ?? 1,
          timestamp: ++this.testClock,
          ...(recorded?.branchId !== undefined ? { branchId: recorded.branchId } : {}),
        }),
      );
      this._ledger.push(step);
      steps.set(test.commitId, step);
      // THE CHECK. A readable test either carries the row it got, and the row
      // computed here is compared with it, or it carries none and is listed as
      // unchecked. Neither stops the replay: the acts happened either way.
      if (recorded !== undefined) {
        const differs = ledgerRowDifferences(recorded, step);
        if (differs.length > 0) rejudged.push(deepFreeze({ commitId: test.commitId, recorded, computed: step, differs }));
      } else if (test.act !== undefined) unchecked.push(test.commitId);
    }
    return { steps, unreadable, rejudged, unchecked };
  }

  /** Every (view, emission kind) this dashboard can be acted on with — see `./offers.ts`. */
  private offersNow(): Offer[] {
    return offersOf(this.runtime.links.views);
  }

  /** The current cursor — the one id every offer in an answer is good at. See `./offers.ts`. */
  private offerStamp(): string {
    return offerStampOf(this._cursor);
  }

  /** The act door's half of the offer: the named offer must be current, and its node must have that voice; a session may require one. */
  private offerGuard(verb: DispatchVerb, viewId: string, kind: EmissionKind, asOf: string | undefined, intent: DispatchResult['intent'], actor?: Actor): DispatchResult | null {
    if (asOf === undefined && !this.requireOffer) return null;
    const voiced = this.offersNow().some((o) => o.viewId === viewId && o.kind === kind);
    const current = this.offerStamp();
    if (asOf === undefined) {
      return this.reject(verb, intent, this.gapLedger.file('stale-offer', verb, `this session requires the \`asOf\` from whats_here${voiced ? ` — the current position is ${current}` : ` — and view "${viewId}" has no ${kind} voice`}`, viewId), actor);
    }
    if (!voiced) return this.reject(verb, intent, this.gapLedger.file('stale-offer', verb, `asOf ${asOf} names view "${viewId}" ${kind} — view "${viewId}" has no ${kind} voice`, viewId), actor);
    if (isEarlierOfferStamp(asOf)) return this.reject(verb, intent, this.gapLedger.file('stale-offer', verb, 'This offer uses the 3.x stamp. Read whats_here again and use its asOf for this position.', viewId), actor);
    return this.positionGuard(verb, viewId, asOf, intent, actor);
  }

  /**
   * The position half of the offer: an act that names `asOf` lands only where the session stands at that stamp.
   * Judged at the door AND again just before the commit is written (the probe doors read the engine in between,
   * so another act can commit meanwhile): nothing slips between the judgement and the commit. An act that names
   * no `asOf` is not judged here.
   */
  private positionGuard(verb: DispatchVerb, viewId: string | undefined, asOf: string | undefined, intent: DispatchResult['intent'], actor?: Actor): DispatchResult | null {
    if (asOf === undefined || asOf === this.offerStamp()) return null;
    return this.reject(verb, intent, this.gapLedger.file('stale-offer', verb, this.movedSince(asOf), viewId), actor);
  }

  /** The one sentence of a position that moved: the stamp an act or an approval named, and where the session stands. */
  private movedSince(asOf: string): string {
    return `asOf ${asOf} is stale — the position moved since whats_here answered; the current position is ${this.offerStamp()}`;
  }

  /**
   * AN ACT LANDS ONLY WHERE IT READ. An act reads the session (its rows, its selections, the cursor), may await
   * the engine, and then commits; if the history moved in between (a seek, a step, a fork, another act landing
   * first), a commit at the new place would claim an act on a state it never saw. So every door that awaits
   * before its commit judges here, just before it, with nothing awaited between: the position it read
   * (`readAt`, the cursor when its invocation opened) must still be where the session stands. If not, it lands
   * nothing and answers the refusal of a moved position (`stale-offer`), naming where it read and where the
   * session is now. An act that names `asOf` is judged by that first, in the words it always was.
   */
  private heldGuard(verb: DispatchVerb, viewId: string | undefined, asOf: string | undefined, readAt: string | null, intent: DispatchResult['intent'], actor?: Actor): DispatchResult | null {
    const named = this.positionGuard(verb, viewId, asOf, intent, actor);
    if (named !== null) return named;
    const moved = this.movedFrom(readAt);
    return moved === undefined ? null : this.reject(verb, intent, this.gapLedger.file('stale-offer', verb, moved, viewId), actor);
  }

  /** The sentence of a position that moved since an act read it at `readAt`, or `undefined` while the session still stands there. */
  private movedFrom(readAt: string | null, what?: string): string | undefined {
    return readAt === this._cursor ? undefined : movedWhileRunning(readAt, this._cursor, what);
  }

  /** A clear remembers what it cleared (only a live clause can be cleared; clearing nothing notes nothing). */
  private liveQuestionOf(viewId: string): unknown {
    return this.activeFilters.get(viewId)?.kind === 'neighbourhood'
      ? liveWalkQuestion(this.log, this.activeFilterCommits.get(viewId))
      : undefined;
  }

  private noteCleared(viewId: string, clearedBy: string): void {
    const prev = this.activeFilters.get(viewId);
    if (prev === undefined) return;
    // the two live maps are written together (every door, and `rebuildFold`), so a live clause always has its landing commit — read
    // here, BEFORE every caller drops it, so an edge that `leave`s the clause in force finds its travelled sets under the same key
    this.clearedFilters.set(viewId, { clause: prev, clearedBy, landedBy: this.activeFilterCommits.get(viewId)! });
  }

  /** A clear `by` landed (or a fold reads it): the view's selection drops, and a clear that is not an undo or a making-room remembers what it was. */
  private dropSelection(viewId: string, by: CommitRecord): void {
    if (by.cause.revertOf === undefined && by.cause.replacedBy === undefined) this.noteCleared(viewId, by.id); // an undo takes the selection back, it does not "clear" it; nor does a clear that makes room for a saved picture
    this.activeFilters.delete(viewId);
    this.activeFilterCommits.delete(viewId); // a cleared selection is no longer an input dependency
  }

  /**
   * THE CLEAR FORM OF `select` (`./clearAll.ts`): what it names, read once, against what is in force HERE. Two or
   * more selections land as ONE commit (`selections:clear`, `CommitRecord.clears`), or nothing; one comes back as
   * the ordinary clear of that one, for the select door to judge and land as it lands every clear; nothing in
   * force, a malformed ask, or (in a session that requires one) a missing offer is refused in a sentence.
   */
  private clearAllFrom(
    action: Extract<DispatchAction, { clear: unknown }>,
    intent: DispatchResult['intent'],
    as: Actor | undefined,
    agentCall: AgentCallIdentity | undefined,
    asOf: string | undefined,
    approved: Approved | undefined,
  ): DispatchResult | Exclude<DispatchAction, { clear: unknown }> {
    const ask = readClearAsk(action.viewId, action.clear);
    if (!ask.ok) return this.reject('select', intent, this.gapLedger.file('guard-failed', 'select', ask.issue, CLEAR_ALL_VIEW_ID), as);
    // what is in force is read HERE, so a named position is judged first: a clear read elsewhere clears nothing
    if (asOf !== undefined && isEarlierOfferStamp(asOf)) {
      return this.reject('select', intent, this.gapLedger.file('stale-offer', 'select', 'This offer uses the 3.x stamp. Read whats_here again and use its asOf for this position.'), as);
    }
    const moved = this.positionGuard('select', undefined, asOf, intent, as);
    if (moved !== null) return moved;
    const inForce = [...this.activeFilters.entries()].map(([viewId, clause]) => selectionInfoOf(viewId, clause));
    const cleared = clearedInForce(inForce, ask.views);
    if (cleared.length === 0) return this.reject('select', intent, this.gapLedger.file('guard-failed', 'select', nothingToClear(ask.views), CLEAR_ALL_VIEW_ID), as);
    const correlated = { ...(action.correlationId !== undefined ? { correlationId: action.correlationId } : {}), ...(action.asOf !== undefined ? { asOf: action.asOf } : {}) };
    if (cleared.length === 1) return { ...clearAction(cleared[0]!.viewId, cleared[0] as unknown as PredicateClause, action.cause), ...correlated };
    // an offer is the position's stamp: a clear of several names the position, never one view's voice
    if (this.requireOffer && asOf === undefined) {
      return this.reject('select', intent, this.gapLedger.file('stale-offer', 'select', `this session requires the \`asOf\` from whats_here — the current position is ${this.offerStamp()}`), as);
    }
    // what is in force was read above, and nothing is awaited between that read and this commit: it lands where it read
    return this.withPublication('select', (publication) => {
      const { record } = publication.commit(bindPointAppend(this, action.cause, {
        ...(agentCall !== undefined ? { agentCall } : {}),
        ...approvalOf(approved),
        id: this.nextId(),
        parent: this._cursor, // R8 branch-on-act: a clear from a past cursor branches, as every act does
        ...(action.correlationId !== undefined ? { correlationId: action.correlationId } : {}),
        viewId: CLEAR_ALL_VIEW_ID,
        actorMeta: CLEAR_ALL_SOURCE_META, // constant per source — WHO acted lives in the cause
        kind: 'point',
        field: CLEAR_ALL_FIELD,
        value: null,
        clears: cleared,
        cause: stampCause(action.cause, 'select', as),
      }), ({ record: landed, cleared: clauses }) => cleared.forEach((c, i) => this.notifyAdapter(c.viewId, clauses![i]!, 'select', landed.id)));
      this.landed(record);
      for (const c of cleared) this.dropSelection(c.viewId, record);
      return { ok: true, verb: 'select', intent, commit: record };
    });
  }

  /** This position's own lineage, root→cursor — the read law 5 is about. See `./branchPath.ts`. */
  private branchPath(cursorId: string | null): CommitRecord[] {
    return branchPathOf(this.log.records, cursorId);
  }

  /**
   * R4 — note the commit that landed one or more props on a keyed fold, last
   * wins. WHY one helper for two maps: the encoding fold and the layout fold
   * are the same shape (a key, a prop map, last-wins per prop), and both are
   * written twice — once live by their door, once by `rebuildFold` on a seek.
   * Four copies of one rule is how a fold and its commit-id twin drift apart.
   */
  private noteFoldCommits(into: Map<string, Record<string, string>>, key: string, props: readonly string[], commitId: string): void {
    const current = into.get(key) ?? {};
    into.set(key, Object.freeze({ ...current, ...Object.fromEntries(props.map((prop) => [prop, commitId])) }));
  }

  /**
   * Rebuild the resolved selection fold (active filters + their input-selection
   * commit ids) as the PURE fold of the branch path root→cursor. Only real view
   * probes fold into the selection; annotation/analysis/encoding commits (whose
   * viewIds are not declared views) and reserved-field commits are inert. A
   * cleared interval drops the view's filter, exactly as `doProbe` does live.
   *
   * Also rebuilds `activeEncodings` (the `reencode` verb's fold, SPEC Q6 8th
   * verb): seeded from each declared view's `initial` map AND from each of its
   * LAYERS' (under the layer's address), then overridden by every `encoding:`
   * commit on the path, in order — so `seek` restores whatever channel→field
   * mapping was live at that point in history, and a declared layer binding is
   * still there afterwards because no commit ever moved it.
   */
  private rebuildFold(cursorId: string | null): void {
    this.travelWrites += 1; // counted with the record writes, so a rebuilt fold never reuses a set worked out before it — a guard: no known case gets past the key's other inputs
    this.activeFilters.clear();
    this.activeFilterCommits.clear();
    this.clearedFilters.clear();
    this.activeEncodings.clear();
    this.activeEncodingCommits.clear();
    this.activeLinks.clear();
    this.activeLinkCommits.clear();
    this.activeLayouts.clear();
    this.activeLayoutCommits.clear();
    for (const view of this.runtime.views.values()) {
      if (view.encoding?.initial) this.activeEncodings.set(view.viewId, Object.freeze({ ...view.encoding.initial }));
      // THE FRAME IS ITS LAYERS, for the encoding plane too. The fold is keyed by
      // ADDRESS — the same addresses `activeSelections` and `addressesOf` use — so
      // a layer's declared axes seed it under the layer's address exactly as a
      // view's do under the view's id. WHY: a layer's bindings ARE declared on the
      // layer, and the desk that draws the layer must read them where every other
      // binding is read; before this, a layered view with no view-level `initial`
      // (a frame) answered nothing at all and each host carried the axes as
      // literals of its own. `activeEncodingCommits` stays unseeded, as it always
      // was: a declared binding has no commit, and a layer has no later one either.
      for (const [address, layer] of layerAddressesOf(view)) if (layer.initial) this.activeEncodings.set(address, Object.freeze({ ...layer.initial }));
    }
    this.activeProse.clear();
    this.activeProposals.clear();
    for (const [viewId, slots] of this.runtime.prose) this.activeProse.set(viewId, new Map(Object.entries(slots) as [ProseSlot, ProseRecord][]));
    for (const rec of this.branchPath(cursorId)) {
      if (rec.viewId.startsWith(LINK_VIEW_PREFIX)) {
        // Layer 4: an edited edge, last-wins per edge id; null un-declares it
        const id = rec.viewId.slice(LINK_VIEW_PREFIX.length);
        if (rec.value === null) {
          this.activeLinks.delete(id);
          this.activeLinkCommits.delete(id); // R4: the commit-id twin is cleared WITH its value — an un-declared edge shapes nothing
        } else {
          this.activeLinks.set(id, rec.value as LinkDecl);
          this.activeLinkCommits.set(id, rec.id);
        }
        continue;
      }
      if (rec.viewId.startsWith(ENCODING_VIEW_PREFIX)) {
        const targetViewId = rec.viewId.slice(ENCODING_VIEW_PREFIX.length);
        const current = this.activeEncodings.get(targetViewId) ?? {};
        // a binding set (the `*` marker) carries several channels in one commit
        const landedChannels = isEncodingSet(rec) ? encodingSetOf(rec) : { [rec.field]: String(rec.value) };
        this.activeEncodings.set(targetViewId, Object.freeze({ ...current, ...landedChannels }));
        this.noteFoldCommits(this.activeEncodingCommits, targetViewId, Object.keys(landedChannels), rec.id); // R4
        continue;
      }
      // LY-1: the layout fold — last-wins per (scope, prop), exactly like the
      // encoding fold above, so seek/switchPath restore the OLD arrangement.
      // No initial seeding: an empty scope means "the consumer's default".
      if (rec.viewId.startsWith(PROSE_VIEW_PREFIX)) {
        const viewId = rec.viewId.slice(PROSE_VIEW_PREFIX.length);
        if (rec.field.endsWith(PROPOSAL_LANE)) this.foldProposal(viewId, rec.field.slice(0, -PROPOSAL_LANE.length) as ProseSlot, rec.value as ProseProposal, rec.id);
        else this.foldProse(viewId, rec.field as ProseSlot, rec.value === null ? null : (rec.value as ProseRecord));
        continue;
      }
      if (rec.viewId.startsWith(LAYOUT_VIEW_PREFIX)) {
        const scope = rec.viewId.slice(LAYOUT_VIEW_PREFIX.length);
        const current = this.activeLayouts.get(scope) ?? {};
        this.activeLayouts.set(scope, Object.freeze({ ...current, [rec.field]: String(rec.value) }));
        this.noteFoldCommits(this.activeLayoutCommits, scope, [rec.field], rec.id); // R4
        continue;
      }
      // a clear of several selections as one act: each view it names drops its selection, exactly as its own clear would
      for (const cleared of clearsOf(rec)) this.dropSelection(cleared.viewId, rec);
      if (!this.holdsView(rec.viewId)) continue; // skip annotation:/analysis: commits (a layer address is a view's place, and folds)
      if (RESERVED_PROBE_FIELDS.has(rec.field)) continue;
      if (isClearedSelection(rec)) {
        // a cleared interval, cell, match — or point — drops the filter (ONE rule, shared with the branch fold);
        // what it WAS is kept for the edges whose `onClear` says leave or excludeAll
        this.dropSelection(rec.viewId, rec);
      } else {
        this.clearedFilters.delete(rec.viewId);
        this.activeFilters.set(rec.viewId, recordClause(rec));
        this.activeFilterCommits.set(rec.viewId, rec.id);
      }
    }
  }

  branches(): readonly BranchInfo[] {
    const records = this.log.records;
    if (records.length === 0) return [];
    const childCount = new Map<string, number>();
    for (const r of records) {
      if (r.parent !== null) childCount.set(r.parent, (childCount.get(r.parent) ?? 0) + 1);
    }
    return records
      .filter((r) => (childCount.get(r.id) ?? 0) === 0) // a leaf (no children) is a branch tip
      .map((leaf) => ({
        tip: leaf.id,
        length: this.branchPath(leaf.id).length,
        actor: leaf.cause.requestedBy,
        active: leaf.id === this._head,
      }));
  }

  // ── named paths (BR-1: refs + HEAD beside the log; journaled ref-events) ────

  paths(opts: PathsListOptions = {}): readonly PathInfo[] {
    return listSessionPaths(this.refs, this.log.records, id => this.branchPath(id), opts);
  }

  switchPath(name: string, actor?: Actor): SwitchPathResult {
    const result = namedMove(this, this.refs, this._cursor, name, actor, tip => {
      this.seekTo(tip);
      this._head = tip;
    });
    return result.ok ? result : this.lifecycleGap('switchPath', result.detail, name, actor);
  }

  renamePath(from: string, to: string, actor?: Actor): RenamePathResult {
    const res = this.refs.rename(from, to);
    if (!res.ok) {
      return this.lifecycleGap('renamePath', res.detail, from, actor);
    }
    side(this, actor, { kind: 'rename-path', from, name: to });
    return { ok: true, name: to };
  }

  private recordAt(id: string): CommitRecord | undefined {
    return this.log.records.find((record) => record.id === id);
  }

  private sourceVersion(table: string): string | null {
    return this.runtime.sources[table]?.version ?? null;
  }

  newPathAt(commitId: string, name?: string, actor?: Actor): NewPathResult {
    const record = this.recordAt(commitId);
    if (!record) {
      return this.lifecycleGap('newPathAt', `no commit "${commitId}" to start a path at`, commitId, actor);
    }
    const chosen = name ?? uniqueSlug(slugForCommit(record), (n) => this.refs.has(n));
    const res = this.refs.createAt(chosen, commitId);
    if (!res.ok) {
      return this.lifecycleGap('newPathAt', res.detail, chosen, actor);
    }
    side(this, actor, { kind: 'new-path', name: res.name, to: commitId });
    // The new path is the active lineage: the next act extends its tip.
    this.seekTo(commitId);
    this._head = commitId;
    return { ok: true, name: res.name, cursor: commitId };
  }

  // ── the trail lifecycle (TL-1: refs move, commits are forever) ─────────────

  /** An approval names a position the session no longer stands at: the one refusal of a moved position (`stale-offer`), for a door that is not `dispatch`. */
  private refusedElsewhere(op: GapOp, asOf: string, target: string, actor: Actor): { ok: false; gap: GapRow } {
    const gap = this.gapLedger.file('stale-offer', op, this.movedSince(asOf), target);
    this.noteRefused(actor, gap);
    return { ok: false, gap };
  }

  /** File a lifecycle rejection as a typed gap (R14) — never a silent no-op. */
  private lifecycleGap(op: GapOp, detail: string, target: string, actor?: Actor): { ok: false; gap: GapRow } {
    const gap = this.gapLedger.file('guard-failed', op, detail, target);
    this.noteRefused(actor, gap);
    return { ok: false, gap };
  }

  archivePath(name: string, opts: { as?: Actor } = {}): ArchivePathResult {
    const res = this.refs.archive(name, opts.as ?? this.defaultActor);
    if (!res.ok) return this.lifecycleGap('archivePath', res.detail, name, opts.as ?? this.defaultActor);
    // The cursor does NOT move: hiding a path is a change of VIEW, not of
    // position — you are still standing exactly where you were standing.
    side(this, opts.as ?? this.defaultActor, { kind: 'archive', name });
    return { ok: true, name, tip: res.tip, detached: res.detached };
  }

  restorePath(name: string, opts: { as?: Actor } = {}): RestorePathResult {
    const res = this.refs.restore(name, opts.as ?? this.defaultActor);
    if (!res.ok) return this.lifecycleGap('restorePath', res.detail, name, opts.as ?? this.defaultActor);
    side(this, opts.as ?? this.defaultActor, { kind: 'restore', name });
    return { ok: true, name, tip: res.tip };
  }

  discardFromHere(opts: { at?: string; as?: Actor } = {}): DiscardResult {
    const at = opts.at ?? this._cursor;
    if (at === null) return this.lifecycleGap('discardFromHere', 'there are no steps yet — nothing to discard', '', opts.as ?? this.defaultActor);
    if (!this.log.records.some((r) => r.id === at)) {
      return this.lifecycleGap('discardFromHere', `no commit "${at}" to discard from`, at, opts.as ?? this.defaultActor);
    }
    const target = pathToRewind(this.refs, id => this.branchPath(id), at);
    if ('detail' in target) return this.lifecycleGap('discardFromHere', target.detail, at, opts.as ?? this.defaultActor);

    // The abandoned future is NAMED from the tip it ends at, so it reads back as
    // itself in the archived list ("discarded-premium-focus"), and is unique.
    const tipRecord = this.recordAt(target.tip) as CommitRecord;
    const keepAs = uniqueSlug(`discarded-${slugForCommit(tipRecord)}`, (n) => this.refs.has(n));
    const res = this.refs.discardTo(target.name, at, keepAs, opts.as ?? this.defaultActor);
    /* v8 ignore next 2 -- refs.discardTo re-checks what pathToRewind + uniqueSlug already guarantee: a live, non-archived ref whose tip differs from `at` (the attached arm can only name a ref HEAD rides, and the frozen-ref rule keeps HEAD off archived refs — refs.ts's `_archived ⊆ _branches` + rename-refuses-archived invariants, both pinned in src/branches/lifecycle.test.ts; the detached arm draws heirs from `branches()`, visible only), and a free, valid keepAs. The arm is a belt on the ref layer's own contract, unreachable through this method. */
    if (!res.ok) return this.lifecycleGap('discardFromHere', res.detail, target.name, opts.as ?? this.defaultActor);

    side(this, opts.as ?? this.defaultActor, { kind: 'discard', name: target.name, to: at, kept: keepAs });
    // The path now ends here: head AND cursor sit at `at`, fold rebuilt there.
    this._head = at;
    this.seekTo(at);
    const steps = this.branchPath(target.tip).length - this.branchPath(at).length;
    return { ok: true, path: target.name, at, kept: res.kept, keptTip: res.from, steps };
  }

  async adoptPath(name: string, opts: { as?: Actor; agentCall?: AgentCallIdentity; correlationId?: string; approval?: StatedApproval } = {}): Promise<AdoptPathResult> {
    const identity = parseAgentCall(opts.agentCall, { optional: true });
    const refusedFor = opts.as ?? this.defaultActor;
    if (!identity.ok) return this.lifecycleGap('adoptPath', identity.detail, name, refusedFor);
    // who approved the adopt, as the host states it beside it (`./approvedAct.ts`): recorded on every commit the adopt
    // lands. The approval of an adopted step's ORIGINAL stays on the original; this one is of the adopt itself.
    const stated = readApproved(opts.approval);
    if (!stated.ok) return this.lifecycleGap('adoptPath', stated.detail, name, refusedFor);
    const approved = stated.approved;
    // a position the approver was shown: the adopt starts only there, and each step lands only where the adopt's
    // own last step left the session (the act door judges each, at its door and again at its commit)
    let expected = approved?.asOf;
    if (expected !== undefined && expected !== this.offerStamp()) return this.refusedElsewhere('adoptPath', expected, name, refusedFor);
    opts = { as: opts.as, agentCall: identity.identity, correlationId: opts.correlationId };
    const sourceTip = this.refs.tipOf(name); // archived paths answer too — adopting from one is fair
    if (sourceTip === undefined) return this.lifecycleGap('adoptPath', `no path named "${name}"`, name, opts.as ?? this.defaultActor);
    if (name === this.refs.currentBranch()) {
      return this.lifecycleGap('adoptPath', `"${name}" is the path you are on — there is nothing to adopt`, name, opts.as ?? this.defaultActor);
    }
    const { ancestor, steps } = stepsSinceAncestor(this.log.records, sourceTip, this._cursor);
    // Every plan is measured against where the adopt STARTED, so a conflict
    // means "your own path already touched this since the fork" — never "an
    // earlier step of this same replay touched it".
    const originTip = this._cursor;

    const report: AdoptStep[] = [];
    let movedUnder: string | undefined;
    // AN ADOPT IS BOUND TO THE POSITION IT READ (`heldGuard`): each step lands only where the adopt's own last
    // step left the session. A move between steps stops it — that step and every later one are not sent
    let standsAt = originTip;
    for (const step of steps) {
      if (movedUnder !== undefined) {
        report.push({ commitId: step.id, applied: false, conflicts: [], skippedReason: movedUnder });
        continue;
      }
      if (this._cursor !== standsAt) {
        // an approval names the position its approver was shown, and is refused in those words
        movedUnder = expected !== undefined
          ? this.movedSince(expected)
          : movedWhileRunning(standsAt, this._cursor, report.some((r) => r.applied) ? 'the steps it adopted stay landed and the rest of the path was not adopted' : undefined);
        this.noteRefused(refusedFor, this.gapLedger.file('stale-offer', 'adoptPath', movedUnder, name));
        report.push({ commitId: step.id, applied: false, conflicts: [], skippedReason: movedUnder });
        continue;
      }
      if (step.viewId.startsWith(CHART_VIEW_PREFIX)) {
        // RP-3: a chart registration is a proposal, not a state change — it has
        // to pass its own governed pipeline here, so replaying its commit would
        // be a forgery. Honest skip; propose it again on this path.
        report.push({
          commitId: step.id,
          applied: false,
          conflicts: [],
          skippedReason: 'an agent-authored chart is proposed, not replayed — propose it again on this path',
        });
        continue;
      }
      const plan = planBringOver(this.log.records, step.id, originTip);
      /* v8 ignore next 4 -- planBringOver rejects ONLY unknown commit ids; `step.id` came from this log's own ancestor chain and `originTip` is the live cursor, so both are always present — this arm is a type guard, never a reachable path */
      if (!plan.ok) {
        report.push({ commitId: step.id, applied: false, conflicts: [], skippedReason: plan.detail });
        continue;
      }
      // A replay runs REAL third-party code — an analysis def's own stage — and
      // it can THROW. One throwing step must not abort the run and lose the
      // report the caller is owed: catch it, file the typed gap (R14 — never a
      // silent drop), and carry on with the next step. The report stays honest
      // about exactly which step failed and why.
      //
      // A mounted adapter used to be the other source of throws here, and the
      // report it produced was a LIE: the step's commit had already landed, and
      // the run reported it `applied: false`. Adapter notification is outbound
      // now (see `notifyAdapter`), so a throwing renderer leaves an applied
      // step and an `effect-failed` gap — which is what actually happened.
      let landed: BringOverResult;
      try {
        landed = await this.#executePlan(plan, { replayedFrom: step.id }, 'adoptPath', opts.as, {
          ...opts,
          ...(approved !== undefined ? { approval: { ...approved.approval, ...(expected !== undefined ? { asOf: expected } : {}) } } : {}),
        });
      } catch (error) {
        const detail = `replaying this step threw: ${messageOf(error)}`; // ONE spelling of "what did it say" — see messageOf
        this.gapLedger.file('guard-failed', 'adoptPath', detail, step.id);
        report.push({ commitId: step.id, applied: false, conflicts: plan.conflicts, skippedReason: detail });
        continue;
      }
      if (!landed.ok) {
        report.push({ commitId: step.id, applied: false, conflicts: plan.conflicts, skippedReason: landed.gap.detail });
        // the session moved under the step while it read: nothing more is sent (the step's own refusal is its record)
        if (landed.gap.code === 'stale-offer' && this._cursor !== standsAt) movedUnder = landed.gap.detail;
        continue;
      }
      // the next step lands only where this one left the session
      if (landed.commit) {
        standsAt = landed.commit.id;
        if (expected !== undefined) expected = offerStampOf(landed.commit.id);
      }
      report.push({
        commitId: step.id,
        applied: true,
        recipe: plan.recipe,
        // Absent when the replay honestly landed nothing (a degenerate analysis
        // re-run spends no wealth and commits nothing — R14).
        ...(landed.commit ? { landedAs: landed.commit.id } : {}),
        conflicts: plan.conflicts,
      });
    }

    const applied = report.filter((s) => s.applied).length;
    return {
      ok: true,
      path: name,
      ancestor,
      steps: report,
      applied,
      skipped: report.length - applied,
      conflicts: [...new Set(report.flatMap((s) => s.conflicts))],
    };
  }

  /**
   * Rows (default table) under one tip's folded selections. Honest `null`
   * when the backend cannot serve rows — never a fake 0. Selections in a
   * session-authored log always target declared views (doProbe guard), so the
   * fold's selection entries are exactly the active filters at that tip.
   */
  /**
   * THE EXTENT ON THE RECORD at one commit: how many rows `table`'s `growing`
   * source had accumulated when that commit landed (`../log/log.ts` ·
   * `CommitRecord.extents`), or `undefined` when nothing there names one — which
   * is every commit of every def that declared no arrival.
   */
  private extentStampedAt(table: string, at: string): number | undefined {
    // `at` has already been resolved against THIS log by its caller (`rowsAtTip` runs
    // after `foldDiff` proved the tips exist), so there is a record — and a commit made
    // when nothing grew simply names no extent
    const record = this.recordAt(at)!;
    return record.extents?.[table];
  }

  /**
   * …and what a read AT THE CURSOR is bounded by.
   *
   * **THE LAW: at the head you read what has landed; behind it you read the
   * extent the commit named.** The head is where the present is, and a growing
   * source's whole purpose is that rows arriving there are seen. Behind it the
   * cursor is a position in the record, and the record says how many rows there
   * were — so stepping back shows the number over the prefix that existed THEN,
   * which is correct and was impossible before the stamp existed. It costs
   * nothing when nothing grows: no commit carries an extent, so no read is ever
   * bounded.
   *
   * It is the same law `neighbourhood.ts` already states one axis along — a read
   * at a cursor answers about THAT cursor — extended from which CLAUSES were
   * folded to which ROWS had arrived.
   */
  private extentHere(table: string): number | undefined {
    return this.extentsHere()?.[table];
  }

  /** …every table's at once: the cursor's commit's `extents`, or `undefined` at the head (and before any commit). */
  private extentsHere(): Readonly<Record<string, number>> | undefined {
    const at = this._cursor;
    return at === null || at === this._head ? undefined : this.recordAt(at)!.extents;
  }

  private async rowsAtTip(tip: string): Promise<number | null> {
    const table = this.defaultTable;
    const clauses = await this.judgeableOn(table, this.clausesAtTip(tip, table), tip);
    return this.selectedCount(table, clauses, this.extentStampedAt(table, tip), tip);
  }

  /**
   * The clauses in force at one commit that reach `table`: the fold at that tip,
   * each selection rebuilt with the builder the live path uses. The per-table rule
   * is `clauseReaches` — a view's clause reaches every table, a layer's only its own.
   */
  private clausesAtTip(tip: string, table: string): PredicateClause[] {
    // a layer's clause on another table is that table's (clausesOn)
    return this.selectionsAtTip(tip).filter(({ viewId }) => this.clauseReaches(viewId, table)).map(({ clause }) => clause);
  }

  /** Every selection in force at one commit, by the address that made it: the fold at that tip, each clause rebuilt with the builder the live path uses. */
  private selectionsAtTip(tip: string): { readonly viewId: string; readonly clause: PredicateClause }[] {
    const out: { readonly viewId: string; readonly clause: PredicateClause }[] = [];
    for (const entry of foldStateAt(this.log.records, tip).values()) {
      if (entry.kind !== 'selection') continue;
      out.push({
        viewId: entry.viewId,
        clause:
          entry.clause.kind === 'cell'
            ? // a cell fold entry always carries its pair (fold.ts sets it from the record)
              { kind: 'cell', fields: entry.clause.fields!, value: entry.clause.value as CellClause['value'] }
            : entry.clause.kind === 'neighbourhood'
              ? // a neighbourhood entry carries its endpoint pair the same way — the walked ids are the predicate
                probeClause('neighbourhood', entry.clause.field, entry.clause.value, entry.clause.fields!)
              : // point, interval, match — the same builder the live path uses, so a match keeps its kind
                probeClause(entry.clause.kind, entry.clause.field, entry.clause.value),
      });
    }
    return out;
  }

  async compare(aRef: string, bRef: string): Promise<CompareResult> {
    // A ref is a path NAME when one exists, else it is taken as a commit id.
    const tipA = this.refs.tipOf(aRef) ?? aRef;
    const tipB = this.refs.tipOf(bRef) ?? bRef;
    const diff = foldDiff(this.log.records, tipA, tipB);
    if (!diff.ok) {
      const missing = diff.missing.join(', ');
      return { ok: false, gap: this.gapLedger.file('guard-failed', 'compare', `unknown path or commit id(s): ${missing}`, missing) };
    }
    return {
      ok: true,
      a: { ref: aRef, tip: tipA, rows: await this.rowsAtTip(tipA) },
      b: { ref: bRef, tip: tipB, rows: await this.rowsAtTip(tipB) },
      ancestor: diff.ancestor,
      changed: diff.changed,
      onlyA: diff.onlyA,
      onlyB: diff.onlyB,
    };
  }

  // ── bring-over / undo (BR-1: plan via branches/, execute via NORMAL dispatch) ──

  async bringOver(commitId: string, opts: { as?: Actor } = {}): Promise<BringOverResult> {
    const plan = planBringOver(this.log.records, commitId, this._cursor);
    if (!plan.ok) {
      return { ok: false, gap: this.gapLedger.file('guard-failed', 'bringOver', plan.detail, commitId) };
    }
    return this.#executePlan(plan, { replayedFrom: commitId }, 'bringOver', opts.as);
  }

  async undo(commitId: string, opts: { as?: Actor } = {}): Promise<BringOverResult> {
    // a view's sort is a layout note with a prior state: its undo re-lands the order its view had before it
    const sortPlan = this.sortUndoPlan(commitId);
    if (sortPlan !== undefined) return this.#executePlan(sortPlan, { revertOf: commitId }, 'undo', opts.as);
    const plan = planUndo(this.log.records, commitId, this._cursor);
    if (!plan.ok) {
      return { ok: false, gap: this.gapLedger.file('guard-failed', 'undo', plan.detail, commitId) };
    }
    const nativeUndo = plan.conflicts.length === 0 ? undoRows(this) : undefined;
    return this.#executePlan(plan, { revertOf: commitId }, 'undo', opts.as, undefined, nativeUndo);
  }

  /**
   * The undo of a SORT commit (`./viewSort.ts`), or `undefined` for any other
   * commit. A sort is a layout note, and a plain layout note is inert to
   * `planUndo`; but a sort is always WHOLE (each act records the entire
   * order), so the state before it is the last sort of the same view on the
   * commit's own path — or none, the table's own order. The recipe re-lands
   * that order through the sort's own door, like any bring-over. Conflicts:
   * the sorts of that view on the cursor's path the commit's path does not
   * hold (what the undo writes over).
   */
  private sortUndoPlan(commitId: string): { readonly recipe: PlanRecipe; readonly conflicts: readonly string[] } | undefined {
    const rec = this.log.records.find((r) => r.id === commitId);
    if (rec === undefined || rec.field !== SORT_FIELD || !rec.viewId.startsWith(sortLayoutId(''))) return undefined;
    const sameSort = (r: CommitRecord): boolean => r.viewId === rec.viewId && r.field === SORT_FIELD;
    const prior = this.branchPath(rec.parent).filter(sameSort).at(-1);
    const own = new Set(this.branchPath(rec.id).map((r) => r.id));
    const conflicts = this.branchPath(this._cursor).filter((r) => sameSort(r) && !own.has(r.id)).map((r) => r.id);
    const value = prior === undefined ? encodeSort([]) : String(prior.value);
    return { recipe: { apply: 'layout', scope: rec.viewId.slice(LAYOUT_VIEW_PREFIX.length), prop: SORT_FIELD, value }, conflicts };
  }

  /**
   * Execute a plan through the ONE dispatch entry (commit-on-intent stays in
   * one place — NO new verbs): the landed commit is ordinary, its cause
   * carries `replayedFrom`/`revertOf` (+ `conflicts` when the plan reported
   * any) — so the story survives serialization, replay, and /api/state.
   */
  async #executePlan(
    plan: { readonly recipe: PlanRecipe; readonly conflicts: readonly string[] },
    bookmark: { replayedFrom?: string; revertOf?: string },
    op: 'bringOver' | 'undo' | 'adoptPath',
    as: Actor | undefined,
    attribution?: { readonly agentCall?: AgentCallIdentity; readonly correlationId?: string; readonly approval?: StatedApproval },
    nativeUndo?: ReturnType<typeof undoRows>,
  ): Promise<BringOverResult> {
    const actor = as ?? this.defaultActor;
    // the plan was read at this position; the act it lands is bound to it (`heldGuard`)
    const readAt = this._cursor;
    const cause: Cause = {
      requestedBy: actor,
      computedBy: actor,
      ...bookmark,
      ...(plan.conflicts.length > 0 ? { conflicts: plan.conflicts } : {}),
    };
    const action = await this.#actionForRecipe(plan.recipe, cause, op);
    if ('gap' in action) return { ok: false, gap: action.gap };
    // the recipe was read across an await: a plan made for one position never lands at another. Judged here, and
    // the dispatch below opens at this same position with nothing awaited between, so its own commit judges the rest
    const moved = this.movedFrom(readAt);
    if (moved !== undefined) {
      const gap = this.gapLedger.file('stale-offer', op, moved, actTarget(action));
      this.noteRefused(actor, gap);
      return { ok: false, gap };
    }
    // a replay (undo, bring-over, adopt) answers the current offer for its node when the session requires one —
    // the person chose the step; the offer is the position's stamp, not a second choice. A step whose view has
    // no such voice under THIS definition is refused in its own words (undo never called whats_here).
    let stamped: DispatchAction = action;
    if (this.requireOffer && (action.verb === 'select' || action.verb === 'filter') && !('clear' in action)) {
      const voiced = this.offersNow().some((o) => o.viewId === action.viewId && o.kind === kindOfAct(action));
      if (!voiced) {
        return { ok: false, gap: this.gapLedger.file('stale-offer', op, `this step selects on view "${action.viewId}" ${kindOfAct(action)}, which that view has no voice for — the definition changed since the step was landed`, action.viewId) };
      }
      stamped = { ...action, asOf: this.offerStamp() };
    }
    const correlated = attribution?.correlationId === undefined ? stamped : { ...stamped, correlationId: attribution.correlationId };
    const invoke = () => this.dispatch(correlated, {
      as: actor,
      ...(attribution?.agentCall !== undefined ? { agentCall: attribution.agentCall } : {}),
      ...(attribution?.approval !== undefined ? { approval: attribution.approval } : {}),
    });
    const result = await dispatchNativeUndo(this, nativeUndo, correlated, nativeUndo ? this.refs.currentBranch() : null, this._cursor, actor, invoke);
    if (!result.ok) return { ok: false, gap: result.rejection };
    // An analyze recipe's record rides inside the AnalysisCommit (absent only
    // for a degenerate run, which honestly lands nothing); every other recipe
    // verb (select/filter/reencode/annotate) lands a top-level commit.
    const commit = plan.recipe.apply === 'analysis' ? result.analysis!.commit : result.commit!;
    return {
      ok: true,
      recipe: plan.recipe,
      conflicts: plan.conflicts,
      ...(commit ? { commit } : {}),
      result,
    };
  }

  /** Map a plan recipe onto the ordinary dispatch action that lands it. */
  async #actionForRecipe(recipe: PlanRecipe, cause: Cause, op: 'bringOver' | 'undo' | 'adoptPath'): Promise<DispatchAction | { gap: GapRow }> {
    switch (recipe.apply) {
      case 'clear-selections':
        return clearAllAction(cause, recipe.viewIds);
      case 'selection':
      case 'clear-selection':
        if (recipe.apply === 'selection' && !isClearedSelection(recipe)) return selectionAction(recipe, cause);
        // A recorded clear and an undo with no prior selection dispatch the same kind of clear.
        if (recipe.kind === 'neighbourhood') return { verb: 'select', viewId: recipe.viewId, field: recipe.fields![0], seed: null, cause };
        if (recipe.fields !== undefined) {
          return { verb: 'select', viewId: recipe.viewId, fields: recipe.fields, values: null, cause };
        }
        if (recipe.kind === 'match') return { verb: 'select', viewId: recipe.viewId, field: recipe.field, values: null, cause };
        if (recipe.kind === 'point') return { verb: 'select', viewId: recipe.viewId, field: recipe.field, value: null, cause };
        return { verb: 'filter', viewId: recipe.viewId, field: recipe.field, range: null, cause };
      case 'encoding':
        return { verb: 'reencode', viewId: recipe.viewId, channel: recipe.channel, field: recipe.field, cause };
      case 'clear-encoding': {
        // "Absent at parent" for an encoding means: restore the view's DECLARED
        // initial binding. The encoding commit being undone came from THIS
        // session's log, so doReencode already validated the view + its
        // declared encoding surface — both lookups are safe by construction.
        const initial = this.runtime.views.get(recipe.viewId)!.encoding!.initial?.[recipe.channel];
        if (initial === undefined) {
          return { gap: this.gapLedger.file('guard-failed', op, `view "${recipe.viewId}" declares no initial "${recipe.channel}" binding to restore`, recipe.viewId) };
        }
        return { verb: 'reencode', viewId: recipe.viewId, channel: recipe.channel, field: initial, cause };
      }
      case 'encoding-set': {
        // a null channel means "the declared initial" — resolved here, the same way clear-encoding does above
        const bindings: Record<string, string> = {};
        for (const [channel, field] of Object.entries(recipe.bindings)) {
          const resolved = field ?? this.runtime.views.get(recipe.viewId)!.encoding!.initial?.[channel];
          if (resolved === undefined) {
            return { gap: this.gapLedger.file('guard-failed', op, `view "${recipe.viewId}" declares no initial "${channel}" binding to restore`, recipe.viewId) };
          }
          bindings[channel] = resolved;
        }
        return { verb: 'reencode', viewId: recipe.viewId, bindings, cause };
      }
      case 'analysis':
        return { verb: 'analyze', analysisId: recipe.analysisId, cause };
      case 'annotation':
        if (recipe.finding) return { verb: 'annotate', target: recipe.target, note: recipe.note, finding: recipe.finding, cause };
        return { verb: 'annotate', target: recipe.target, note: recipe.note, cause };
      case 'prose':
        // the plan layer types the record structurally (it imports only the log); doDescribe judges it again before landing
        return { verb: 'describe', viewId: recipe.viewId, slot: recipe.slot as ProseSlot, record: recipe.record as ProseRecord | null, cause };
      case 'link': {
        // the plan layer types the edge structurally (it imports only the log); the real LinkDecl narrows it back here
        const link = recipe.link as LinkDecl;
        return { verb: 'link', ...link, cause };
      }
      case 'clear-link': {
        const link = recipe.link as LinkDecl;
        return { verb: 'link', source: link.source, kind: link.kind, target: link.target, response: null, cause };
      }
      case 'layout': {
        // LY-1: re-land the arrangement prop here through the navigate verb.
        // a sort re-lands through its own door and judge (`./sortAsk.ts`), never the plain layout door, which refuses its scope
        if (recipe.scope.startsWith(sortScope('')) && recipe.prop === SORT_FIELD) {
          const asked = sortAskOfRecorded(recipe.value);
          if ('refusal' in asked) return { gap: this.gapLedger.file('guard-failed', op, asked.refusal, asked.target) };
          return { verb: 'navigate', viewId: recipe.scope.slice(sortScope('').length), sort: asked.ask, cause };
        }
        if (!recipe.scope.startsWith(windowScope(''))) {
          return { verb: 'navigate', viewId: `${LAYOUT_VIEW_PREFIX}${recipe.scope}`, field: recipe.prop, value: recipe.value, cause };
        }
        // a window re-lands through its own door and judge (`./windowAsk.ts`), never the plain layout door, which refuses its scope
        const viewId = recipe.scope.slice(windowScope('').length);
        const cols = await this.effectiveColumnsOf(this.defaultTable);
        if ('rejected' in cols) return { gap: this.gapLedger.file('needs-backend-data', op, cols.rejected, viewId) };
        const bindings = this.windowBindings(viewId, this.runtime.encoding.facetsOf(this.defaultTable, cols));
        const asked = askOfRecorded(recipe.value, this.activeLayouts.get(recipe.scope)?.[WINDOW_FIELD], bindings);
        if ('refusal' in asked) return { gap: this.gapLedger.file('guard-failed', op, asked.refusal, asked.target) };
        return asked.ask === undefined ? { verb: 'navigate', viewId, cause } : { verb: 'navigate', viewId, window: asked.ask, cause };
      }
    }
  }

  /**
   * What each derived column NAME means at the cursor, for one table: the one
   * resolution everything else reads. A name absent from this map is not
   * derived here — either it is declared source data (visible on every branch)
   * or it was computed on a branch the cursor is not on (visible nowhere here).
   * See `src/data/README.md`.
   */
  private derivedAt(table: string, at?: string): ReadonlyMap<string, DerivedColumn> {
    const entries = this.runtime.derived.forTable(this.physicalTableOf(table, at));
    if (entries.length === 0) return EMPTY_DERIVED; // fast path: nothing derived on this table
    return resolveDerived(entries, this.branchPath(at ?? this._cursor).map((r) => r.id));
  }

  // ── derived TABLES: the same resolution, one level out (`src/data/derivedTables.ts`) ──
  /**
   * What each derived table NAME means at the cursor. The twin of
   * {@link derivedAt}, through the SAME {@link resolveDerived}: an aggregate
   * belongs to the act that made it exactly as a derived column does, so it is
   * visible on the branch that cut it, superseded by a later act of the same
   * name on that branch, and absent everywhere else.
   *
   * Flat, not per parent: a table's name is resolved dashboard-wide, because a
   * reader asking for `by_disease` has not said which parent it was cut from —
   * and two acts that cut that name are two tables whichever parents they read.
   */
  private derivedTablesAt(at = this._cursor): ReadonlyMap<string, DerivedTable> {
    const entries = this.runtime.derivedTables.all();
    if (entries.length === 0) return EMPTY_DERIVED_TABLES; // fast path: no act has cut a table
    return resolveDerived(entries, this.branchPath(at).map((r) => r.id));
  }

  /**
   * The same resolution for the tables an act FILLS — a DECLARED table whose
   * rows arrived from a computation (`../data/filledTables.ts`). The registry
   * is the other one's twin, so the reading is the same reading: the fill
   * visible on the branch whose act landed it, superseded by a later fill of
   * that name on the branch, and absent everywhere else.
   *
   * WHY it is a SECOND map and not merged into the one above: what a DERIVED
   * table is (its name, its key, its edge to its parent) is minted from the
   * act's record, and what an act-FILLED table is, is declared. One map would
   * be one shape holding both answers, and every reader of it would have to
   * ask which kind it had before trusting a field.
   */
  private filledTablesAt(at = this._cursor): ReadonlyMap<string, FilledTable> {
    const entries = this.runtime.filledTables.all();
    if (entries.length === 0) return EMPTY_FILLED_TABLES; // fast path: no act has filled a declared table
    return resolveDerived(entries, this.branchPath(at).map((r) => r.id));
  }

  /**
   * The slot a table NAME reads from at the cursor: a derived table's own
   * physical name, an act-filled table's, or the name itself. THE ONE
   * translator — every read of a table goes through it, so a derived table is
   * an ordinary table to every door above (`ask`, `columnsOf`, `viewQuery`),
   * and no door has to know the grammar `src/data/derivedColumns.ts` owns.
   *
   * The two registries can never both answer for one name: a DERIVED table may
   * not take a declared table's name (`writeTable` refuses it), and an
   * act-FILLED table's name is always a declared one. So the order of the two
   * lookups is a reading order, not a precedence.
   *
   * A name an act fills and has NOT filled on this branch resolves to itself —
   * the declared name, whose provider refuses every read in the words that name
   * the act (`../def/actFilled.ts` · `unfilledTableRefusal`). That is the whole
   * cursor law for an act-filled table, and it falls out of this one line.
   */
  private physicalTableOf(table: string, at?: string): string {
    return this.derivedTablesAt(at).get(table)?.physical ?? this.filledTablesAt(at).get(table)?.physical ?? table;
  }

  /**
   * Every physical column slot on the table a NAME reads at the cursor — the
   * whole set, across branches, which is what the row door drops by.
   *
   * Through {@link physicalTableOf} for the store's own reason: a column lands
   * in the SLOT its parent table had when the act ran, and a logical table name
   * is re-minted by every act that cuts it. Keyed by the name, a column landed
   * on `by_disease@s3` would still answer for the `by_disease@s9` a later act
   * cut — a slot the rows are not in, and one `effectiveColumnsOf` correctly
   * does not list, so the column door and the row door would disagree.
   */
  private derivedSlotsOf(table: string, at?: string): ReadonlySet<string> {
    return this.runtime.derived.physicalNames(this.physicalTableOf(table, at));
  }

  /**
   * What the DEFINITION says about the tables AT THIS CURSOR — `tableReachOf`'s
   * reading of the def, with two live corrections layered on top: a MINTED
   * table's real column list (from the act that actually cut it, overriding a
   * stale or absent static reading), then the derived columns visible on this
   * branch added to every list now known.
   *
   * WHY the minted override comes FIRST, and from `derivedTablesAt()` rather
   * than trusting `tableReachOf`'s own `mintedTables(def)` alone: an aggregate
   * declared in `def.analyses` is only a DEFAULT — `declareAnalysis(id, {def})`
   * may register a session-local decl for that SAME id (`registerAnalysis`,
   * `this.localAnalyses`, which `this.analysis()` prefers over the runtime's),
   * and the table it actually mints (`writeTable` → `mintDerivedTable` →
   * `runtime.landDerivedTable`) is recorded in `derivedTablesAt()`, never
   * written back into `this.runtime.def`. Reading the static def alone would
   * judge a column that genuinely exists as `absent` — the false mark this
   * whole packet exists to prevent — the moment an override adds a measure the
   * def never declared. The live record is the ground truth; the static
   * reading is only ever a fallback for a table nothing has minted yet.
   *
   * WHY the derived-COLUMN names must be added on top, and only to lists now
   * known: a column an act computed is not in the definition, so a def-only
   * reading would call it `absent` and a clause naming it would be marked as
   * judging nothing — the same false mark, one level down. A table nothing
   * declares and nothing mints stays unknown: adding only its derived names
   * would make every declared column of it look absent.
   *
   * WHY what the engine LANDED stands in where the definition declares no
   * columns (`../links/reach.ts` · `columnStanding`'s `undeclared`), and only
   * there: declared columns are a PROMISE the def door judged, and the promise
   * is what a reach is a claim about; landed columns are what ARRIVED
   * (`runtime.landedColumns`, written at build and at each re-land — never a
   * cache, `../data/landedColumns.ts`), and where the def promised nothing,
   * what arrived is all there is. A table with declared columns is judged
   * byte-identically to a reach read before the registry existed. So a bare
   * `rows` table is no longer silent to `why()`: the same knowledge the read
   * door narrows on and the overview marks with is the knowledge this reading
   * carries — ONE knowledge, three judges. The tables that stand on a landing
   * are NAMED in the answer (`ReachAt.landed`), because one judgement differs
   * for them (`narrowedAt`). A table nothing landed (a stub; a landing that
   * failed) has no entry and stays `undeclared` — ignorance narrows nothing.
   *
   * Cursor-scoped, like `effectiveColumnsOf` and for the same reason: a minted
   * table or a derived column lives on the branch whose act cut it —
   * `derivedTablesAt()`/`derivedAt()` already resolve that at the cursor, so a
   * seek back that un-mints the target table drops its override here too. The
   * landed list is NOT cursor-scoped — a landing is a fact of the dashboard,
   * like the version beside it — and the derived names are laid over it below
   * exactly as over a declared list, so a column an act computed on a bare
   * `rows` table is known here as it always was.
   */
  private tableReachAt(): ReachAt {
    const base = tableReachOf(this.runtime.def);
    const columns: Record<string, readonly string[]> = { ...base.columns };
    for (const table of this.derivedTablesAt().values()) {
      columns[table.name] = [...table.groupBy, ...table.measures.map((m) => m.as)];
    }
    const landed = new Set<string>();
    for (const table of this.runtime.tables) {
      if (table in columns) continue; // the definition (or the act that minted it) speaks — the promise is the claim
      const entry = this.runtime.landedColumns.get(table);
      if (entry === undefined) continue; // nothing landed, nothing claimed
      columns[table] = entry.columns.map((c) => c.name);
      landed.add(table);
    }
    for (const [table, declared] of Object.entries(columns)) {
      const derived = [...this.derivedAt(table).values()].map((d) => d.name);
      columns[table] = derived.length === 0 ? declared : [...declared, ...derived];
    }
    return { relations: base.relations, columns, landed };
  }

  /**
   * THE ONE JUDGEMENT of "did this clause filter nothing at this table" — asked
   * by `why()`'s {@link reachingCommits} for one view and by the overview's
   * {@link reachedBySource} at every address, over the same
   * {@link tableReachAt} reading, so the two can never mark differently.
   *
   * `narrowedByDef` over the reach is the whole answer where the definition
   * speaks. The ONE exception, where the table stands on a LANDING alone
   * (`ReachAt.landed`): AN AIM THAT MISSED IS NOT AN ACCIDENT (`viewClauses`'s
   * own law) — a column an edge's `mapping` named by hand is an author error
   * the read door refuses by name, never an ordinary "filtered nothing", so it
   * is left unmarked rather than softened into a chip's note. Where the
   * definition itself knows the aimed column is missing (a live minted table
   * outran its static declaration) the mark stands, as it always has: there the
   * def door accepted the aim, and the projection may say what the def can say.
   */
  private narrowedAt(c: ReachingClause, table: string, reach: ReachAt): ReturnType<typeof narrowedByDef> {
    // A TRAVELLED CLAUSE IS NEVER NARROWED: it was re-phrased onto a column this table HAS — the far end of the relation,
    // chosen by `travelOf` as `present` by the same reading — so it was judged. Asserted, not re-checked: one owner of the choice.
    if (c.via !== undefined) return undefined;
    const narrowed = narrowedByDef(c.clause, table, reach);
    if (narrowed !== undefined && reach.landed.has(table) && c.mappedFields?.some((m) => m.to === narrowed.column) === true) return undefined;
    return narrowed;
  }

  /** The provider a table NAME reads from at the cursor. Nothing else in this session asks the runtime for a provider by name. */
  private providerOf(table: string, at?: string): DataProvider | undefined {
    return this.runtime.providerFor(this.physicalTableOf(table, at));
  }

  /**
   * Every table name readable at the cursor: the declared ones, then the
   * derived ones visible on this branch. THE list every door judges a table
   * name against — `runtime.tables` is the MAP's list and does not move, which
   * is exactly why it cannot be the one a walker is answered from.
   */
  tablesAt(): readonly string[] {
    const derived = this.derivedTablesAt();
    return derived.size === 0 ? this.runtime.tables : [...this.runtime.tables, ...derived.keys()];
  }

  /** Every table visible at the cursor as the def and the acts state it — the Sources rows (`./tablesInfo.ts`), branch-scoped. */
  private effectiveTablesOf(): readonly TableInfo[] {
    const read = this.position.tablesTheDashboardReads();
    return tablesInfoOf(this.runtime, [...this.derivedTablesAt().values()], [...this.filledTablesAt().values()])
      .map((t) => (this.runtime.sources[t.name] !== undefined && !read.has(t.name) ? { ...t, unread: true as const } : t));
  }

  /**
   * The edges between tables at the cursor: the declared ones, then the edge
   * each visible derived table MINTED back to its parent.
   *
   * WHY they are not pushed into `runtime.relations`: the declared list is the
   * MAP's, resolved and frozen once at build, and it is shared by every session
   * on this dashboard. A minted edge belongs to ONE act on ONE branch — writing
   * it into the map would make it true for a walker who never made it.
   */
  private relationsAt(): readonly RelationEdge[] {
    const derived = this.derivedTablesAt();
    if (derived.size === 0) return this.runtime.relations;
    const minted: RelationEdge[] = [];
    for (const table of derived.values()) if (table.relation !== undefined) minted.push(table.relation);
    return [...this.runtime.relations, ...minted];
  }

  /** The row key a table NAME carries at the cursor: the def's declared key, or the key an act MINTED from its one group column. */
  private keyOf(table: string): string | undefined {
    const derived = this.derivedTablesAt().get(table);
    return derived === undefined ? this.runtime.def.data[table]!.key : derived.key;
  }

  /**
   * WHERE A RUN'S PER-ROW VALUES LAND (`./rowPlacement.ts`) — asked after the
   * run and before its commit, by both doors that land a column (`declareAnalysis`
   * and `replay`), so a replayed act places its values the way the act did.
   *
   * `undefined`, SYNCHRONOUSLY, when the run read the table its columns land on
   * and no caller handed it rows: the row order is the identity, the values land
   * in it exactly as they always have, and the act's commit is not moved by a
   * single tick. Also `undefined` for a table that is not a table here — nothing
   * can be written there, and the landing door says so as it always did.
   *
   * Otherwise the rows the values were computed on are placed by identity:
   * - over ANOTHER table, the two tables are joined by their keys, or the act is
   *   refused in a sentence when either has none;
   * - over rows a caller HANDED it, they are joined by the table's key; on a
   *   table with no key they land only when they are exactly its own rows in its
   *   order (`sameRows`), and the act is refused in a sentence otherwise.
   * A value is never written by position onto a row it was not computed from.
   */
  private placementFor(analysisId: string, readTable: string, rows: readonly Row[], output: AnalysisOutput, handed: boolean): Placed | Promise<Placed> {
    if (output.as !== 'columns') return undefined;
    const sameTable = output.table === readTable;
    if (sameTable && !handed) return undefined;
    const tables = this.tablesAt();
    if (!tables.includes(output.table)) return undefined;
    // handed rows are said as handed (`RowPlacement.handed`), never as rows the act read from `readTable`
    const from = { table: readTable, key: tables.includes(readTable) ? this.keyOf(readTable) : undefined, rows, handed };
    const onto = { table: output.table, key: this.keyOf(output.table) };
    if (!sameTable) {
      const refusal = keyRefusal(analysisId, from, onto);
      if (refusal !== undefined) return { refusal };
    }
    return this.placeOnRowsOf(analysisId, from, onto);
  }

  /** The read half of {@link placementFor}: the target's rows at the cursor, then the join — or, on a keyless table, the handed rows checked against its own. */
  private async placeOnRowsOf(analysisId: string, from: { readonly table: string; readonly key: string | undefined; readonly rows: readonly Row[]; readonly handed: boolean }, onto: { readonly table: string; readonly key: string | undefined }): Promise<Placed> {
    const rows = from.rows;
    const target = await this.allRows(onto.table);
    if ('rejected' in target) return { ...target, rejected: `analysis "${analysisId}" lands its columns on table "${onto.table}", whose rows could not be read to place them: ${target.rejected}` };
    // only handed rows over the table they land on reach here keyless (another table is judged by `keyRefusal` first)
    if (onto.key === undefined) return sameRows(rows, target) ? undefined : { refusal: handedRowsRefusal(analysisId, onto.table, rows.length) };
    return planPlacement(analysisId, { ...from, key: from.key! }, { ...onto, key: onto.key, rows: target });
  }

  /**
   * What data an act over `table` was true of, for the commit's own stamp — or
   * nothing when the session's hook already answers for this table.
   *
   * The hook (`log.stampData`) stamps every sourced table's version. An act
   * over a table the hook does not name (a derived or act-filled one) adds that
   * table's version, the parent's its rows came from; an empty stamp is the
   * honest answer when nothing is versioned (inline rows never move).
   */
  private dataStampFor(table: string): Readonly<Record<string, string>> | undefined {
    if (table === this.defaultTable) return undefined; // the hook says exactly this, byte-identically
    const all = this.log.stampData?.() ?? {};
    const version = this.dataVersionOf(table);
    return version === undefined || all[table] === version ? all : { ...all, [table]: version };
  }

  /**
   * The data version a table's rows were true of: what its source vouched for,
   * or — for a derived table — the version of the parent its act was cut from.
   * Absent for a table nothing versions (inline rows never move).
   */
  private dataVersionOf(table: string): string | undefined {
    // …and for an act-FILLED table, the version of the parent the act read: an act over THIS
    // table stamps the version its rows came from, exactly as one over an aggregate does.
    return this.sourceVersion(table) ?? this.derivedTablesAt().get(table)?.dataVersion ?? this.filledTablesAt().get(table)?.dataVersion;
  }

  // ── ids ────────────────────────────────────────────────────────────────────
  /**
   * THE IDENTITY LAW: mint the next commit id from the DASHBOARD's counter, not
   * a session-local one. Two sessions on one `buildDashboard` used to both mint
   * `s1`, `s2`, `s3` — and because bookmarks and saved pictures live in a
   * dashboard-level store and NAME COMMIT IDS, a bookmark made in session A was
   * visible in session B and seeking it there silently landed on B's different
   * `s1`. The same name meant one act in A and another in B, with no error.
   *
   * The consequence is that a session's own log has GAPS in its numbering
   * (A holds `s1, s3`; B holds `s2, s4`). That is correct and expected:
   * nothing reads an id as a position — order is the parent chain and `ts` —
   * and the gaps are the visible sign that the identity is dashboard-wide.
   * The spelling is unchanged: still `s` + a number.
   */
  private nextId(): string {
    return `${COMMIT_ID_PREFIX}${++this.runtime.commitIds.minted}`;
  }

  // ── data reads ───────────────────────────────────────────────────────────────
  // Both readers surface a provider REJECTION as a typed `{ rejected }` (never a
  // misleading empty array) so a REQUEST-boundary caller (doProbe / declareAnalysis)
  // can file a `needs-backend-data` gap rather than silently dropping (R14).
  private async allRows(table: string, clauses: readonly PredicateClause[] = [], requireComplete = false): Promise<readonly Row[] | ReadRefusal> {
    const provider = this.providerOf(table);
    if (!provider) return { rejected: `no provider for table "${table}"` };
    // the whole live selection is ONE query to the engine — the session never folds rows in JS after the answer
    const res = await this.ask(table, provider, clauses, { mode: 'rows' });
    // THE ENGINE'S OWN REJECTION rides along, not just the sentence: a read that
    // was refused BY an engine is UNAVAILABLE (`../analysis/types.ts`), and the
    // caller cannot tell that from a string. A table with no provider carries
    // none — nothing rejected it; there was nothing to ask.
    /* v8 ignore next -- every provider's reject() (memory/wasm/server, src/data/*Provider.ts) always supplies a `detail`; `res.reason` fallback is unreachable via the public API */
    if (isRejection(res)) return { rejected: res.detail ?? res.reason, rejection: res };
    if (requireComplete && (!res.rows || !Number.isSafeInteger(res.count) || res.count !== res.rows.length)) {
      return { rejected: `analysis requires complete input for table ${table}; provider returned ${res.rows?.length ?? 0} of ${res.count} rows` };
    }
    /* v8 ignore next -- allRows always requests { mode: 'rows' }, and the only non-rejecting provider (memory) always sets `.rows` in that mode; the `?? []` fallback is unreachable via the public API */
    return res.rows ?? [];
  }

  /**
   * THE ONE DOOR from a clause to an engine. Everything a caller says is in
   * LOGICAL names — the names on the commits, the charts and the screen. The
   * store spells a derived column by the act that made it, so this is where the
   * two meet: fields, sort keys and the column projection go in translated, and
   * the rows come back wearing the names the caller asked for.
   *
   * A table with no derived column resolved at the cursor takes the untouched
   * path — no map, no rewrite, no per-row allocation — which is every table on
   * every dashboard until an analysis lands a column.
   *
   * The `sql` descriptor deliberately keeps the PHYSICAL spelling: it is a
   * record of the column the engine actually read, and that name is the act
   * that produced it. Nothing outside `src/data` reads it.
   */
  private async ask(
    table: string,
    provider: DataProvider,
    clauses: readonly PredicateClause[],
    options: EvaluateOptions,
    at?: string,
  ): Promise<EvaluateResult | DataProviderRejection> {
    // the WHOLE physical set, not just this cursor's: a slot another branch's act landed is in
    // the shared store too, and the row door must drop it rather than hand it out as a column
    const physical = this.physicalTableOf(table, at); // a derived table answers under its act's own slot
    const slots = this.derivedSlotsOf(table, at);
    // THE EXTENT THIS READ IS ANSWERED OVER (`extentHere`). A caller that named one itself
    // keeps it — the read at a commit, `rowsAtTip`, or a travel's fold (`nearValues`), whose
    // `extent` key holding `undefined` says "read every row that has landed": a position reads
    // that fold over its own rows (`./nearFold.ts` · `nearAt`), so the fold is never cut here; everything else is bounded by where the cursor stands, which is
    // `undefined` unless something declared it grows.
    const extent = 'extent' in options ? options.extent : this.extentHere(table);
    const bounded: EvaluateOptions = extent === undefined ? options : { ...options, extent };
    if (slots.size === 0) return provider.evaluate(physical, clauses.length === 0 ? null : clauses, bounded);
    const here = this.derivedAt(table, at);
    const slot = (field: string): string => here.get(field)?.physical ?? field;
    const asked: EvaluateOptions = {
      ...bounded,
      ...(options.columns !== undefined ? { columns: options.columns.map(slot) } : {}),
      ...(options.sort !== undefined ? { sort: options.sort.map((k) => ({ ...k, field: slot(k.field) })) } : {}),
    };
    const mapped = clauses.map((c) => renameClauseFields(c, slot));
    const res = await provider.evaluate(physical, mapped.length === 0 ? null : mapped, asked);
    if (isRejection(res) || res.rows === undefined) return res;
    const back = new Map([...here.values()].map((d) => [d.physical, d.name] as const));
    return { ...res, rows: res.rows.map((r) => renameRowSlots(r, back, slots)) };
  }

  /**
   * The same door for a FIND — the logical/physical translation `ask` owns, over
   * the one question only an engine can answer cheaply.
   *
   * WHY it is a second method and not a flag on `ask`: `ask` hands back rows and
   * a count, a find hands back a POSITION, and one function that returned either
   * would make every caller narrow a union to find out which question it had
   * asked. The translation itself is the same and stays a fast path: a table with
   * nothing derived at this cursor pays no map and no rewrite.
   */
  private async askFind(
    table: string,
    find: FindDoor,
    clauses: readonly PredicateClause[],
    options: FindOptions,
  ): Promise<FindResult | DataProviderRejection> {
    const physical = this.physicalTableOf(table);
    const slots = this.derivedSlotsOf(table);
    if (slots.size === 0) return find(physical, clauses.length === 0 ? null : clauses, options);
    const here = this.derivedAt(table);
    const slot = (field: string): string => here.get(field)?.physical ?? field;
    const asked: FindOptions = {
      ...options,
      columns: options.columns.map(slot),
      ...(options.sort !== undefined ? { sort: options.sort.map((k) => ({ ...k, field: slot(k.field) })) } : {}),
    };
    const mapped = clauses.map((c) => renameClauseFields(c, slot));
    const res = await find(physical, mapped.length === 0 ? null : mapped, asked);
    if (isRejection(res) || res.position === null) return res;
    const back = new Map([...here.values()].map((d) => [d.physical, d.name] as const));
    return { ...res, row: renameRowSlots(res.row, back, slots) };
  }

  private async columnsOf(table: string, at?: string): Promise<readonly ColumnInfo[] | ReadRefusal> {
    const provider = this.providerOf(table, at);
    if (!provider) return { rejected: `no provider for table "${table}"` };
    const res = await provider.columns(this.physicalTableOf(table, at));
    // the engine's own rejection rides along, for `allRows`' reason: an act judged
    // against a table an ENGINE could not describe is UNAVAILABLE, not degenerate
    /* v8 ignore next -- every provider's reject() (memory/wasm/server, src/data/*Provider.ts) always supplies a `detail`; `res.reason` fallback is unreachable via the public API */
    if (isRejection(res)) return { rejected: res.detail ?? res.reason, rejection: res };
    return res;
  }

  /**
   * The names on one table that are the MAP's: declared source data, present
   * before any act and not the trace's to edit. Every store column the derived
   * registry does not know is one — which is why a re-run of an analysis is not
   * a collision with itself (its own earlier output lives in a registered slot,
   * never under the bare name).
   */
  private async declaredColumnsOf(table: string): Promise<Set<string> | { rejected: string }> {
    const cols = await this.columnsOf(table);
    if ('rejected' in cols) return cols;
    const slots = this.derivedSlotsOf(table);
    return new Set(cols.map((c) => c.name).filter((name) => !slots.has(name)));
  }

  /**
   * The columns visible at the cursor — the store's columns, read through
   * {@link derivedAt}.
   *
   * This used to be a second mechanism: the provider stored a derived column
   * under its bare name and the session kept a parallel set of "names that are
   * materialized somewhere" to filter by. The name was branch-scoped and the
   * BYTES were not, so two branches' `risk` were one array and seeking picked
   * the wrong numbers with the right provenance on them. There is one source of
   * truth now — a derived column lives in a slot per ACT, and visibility is what
   * falls out of resolving a name at a position.
   *
   * A store column the registry does not know is DECLARED source data, and is
   * visible on every branch: the map does not move with the walker.
   */
  private async effectiveColumnsOf(table: string, at?: string): Promise<readonly ResolvedColumn[] | ReadRefusal> {
    const cols = await this.columnsOf(table, at);
    if ('rejected' in cols) return cols;
    const slots = this.derivedSlotsOf(table, at);
    if (slots.size === 0) return cols; // fast path: nothing derived on this table
    // physical → the whole registry row, not just its logical name: the row also carries WHAT THE
    // ACT SAID it was landing, and this is the one door that can say which act a logical name is
    // at this cursor (`../data/derivedColumns.ts` · `DerivedColumn.landed`).
    const here = new Map([...this.derivedAt(table, at).values()].map((d) => [d.physical, d] as const));
    const out: ResolvedColumn[] = [];
    for (const c of cols) {
      if (!slots.has(c.name)) {
        out.push(c); // declared source data
        continue;
      }
      const derived = here.get(c.name);
      // derived, and on this branch — carrying the act's own declaration when it made one, so the
      // encoding plane reads a rank as the rank's OWN author declared it and not as its type
      if (derived !== undefined) out.push({ name: derived.name, type: c.type, ...(derived.landed !== undefined ? { landed: derived.landed } : {}) });
    }
    return out;
  }

  /**
   * The current channel→field visual-encoding map for one view, branch-scoped
   * at the cursor.
   *
   * DETACHED by FREEZING, not by copying. This used to hand back the live
   * cached object: mutating it changed what the next read said (`x: 'FORGED'`)
   * with no commit anywhere. A copy per call would also be correct, but this
   * is read several times per view per `overview()` and once per edge in the
   * encoding-link pass, and the fold only ever REPLACES these maps
   * (`set(id, {...current, …})`) — it never writes into one in place. So they
   * are frozen where they are stored, and handing out the object itself is
   * free and safe.
   */
  viewEncodings(address: string): Readonly<Record<string, string>> {
    return this.activeEncodings.get(address) ?? EMPTY_BINDINGS;
  }

  // ── layers: an address resolved against the map (./layers.ts) ───────────────
  /** The place an address names: its view, and its layer when it is a layer address; undefined for an unknown view or layer. */
  private placeOf(address: string): Place | undefined {
    return placeOf(this.runtime.views, address);
  }

  /** True iff the address names a declared view, or a declared layer of one — the guard every `runtime.views.has(viewId)` on an act became. */
  private holdsView(address: string): boolean {
    return this.placeOf(address) !== undefined;
  }

  /**
   * The table an act at this address is gated on. WHY: a view declares no
   * table, so its acts are judged against the session's default table as they
   * always were; a layer declares one, and its acts are judged against that —
   * the whole point of a layer (../def/README.md, "Layers"). An unknown
   * address answers the default so the door that follows can refuse it by name.
   */
  private tableFor(address: string): string {
    const place = this.placeOf(address);
    return place === undefined ? this.defaultTable : tableOf(place, this.defaultTable);
  }

  /**
   * The layer addresses that read for a FRAME — a view whose own address reads
   * no rows (`LinkView.frame`) — or undefined for every address that reads:
   * a plain view, a layered view with its own binding, a layer. Read off the
   * MAP (`runtime.links.views`, the base graph; a `link` edit moves edges,
   * never nodes) so the session never re-derives what the def door decided.
   */
  private frameOf(address: string): readonly string[] | undefined {
    return this.runtime.links.views.find((v) => v.viewId === address)?.frame;
  }

  /** The registry meta a commit at this address lands with — the view's, or the layer's own (a layer is its own source under its address). */
  private metaFor(address: string): ActorMeta {
    return metaOf(this.placeOf(address)!); // every door judged the address before landing
  }

  /**
   * The live clauses a count or a window over `table` may apply. WHY: a view
   * declares no table, so its clause was always applied to whichever table was
   * asked (the single-default-table limit, kept byte-for-byte); a layer's
   * clause names ITS table's columns — applied to another it would be an
   * unknown column, not a filter.
   */
  private async clausesOn(table: string): Promise<PredicateClause[]> {
    return this.judgeableOn(table, [...this.activeFilters].filter(([from]) => this.clauseReaches(from, table)).map(([, clause]) => clause));
  }

  /**
   * The clauses reaching `table` that it can JUDGE — the same narrowing for live counts, claims and comparisons.
   * A comparison resolves column names at each recorded tip, even when the cursor is elsewhere.
   */
  private async judgeableOn(table: string, reaching: PredicateClause[], at?: string): Promise<PredicateClause[]> {
    if (reaching.length === 0) return reaching; // nothing to judge, so nothing to ask the table about
    // LAW 2, from the ONE owner (`./clausesReaching.ts` · `unjudgeableColumn`): a
    // clause naming a column this table does not have is not a claim about these
    // rows, and handing it to an engine refuses the WHOLE read.
    const cols = await this.effectiveColumnsOf(table, at);
    // a table an engine could not DESCRIBE proves nothing about what it lacks, so
    // nothing is narrowed on that ignorance — the read that follows files the
    // authoritative `needs-backend-data` refusal for the same failure.
    if ('rejected' in cols) return reaching;
    const names = new Set(cols.map((c) => c.name));
    return reaching.filter((c) => unjudgeableColumn(c, names) === undefined);
  }

  /** THE per-table rule itself, named once: a view's clause reaches every table; a LAYER's reaches only its own. */
  private clauseReaches(viewId: string, table: string): boolean {
    return this.placeOf(viewId)?.layer === undefined || this.tableFor(viewId) === table;
  }

  /**
   * The commits that landed the clauses `clausesOn` gives that table — the same
   * rule, answering in commit ids instead of clauses.
   *
   * WHY: a related table is read under ITS OWN clauses, so the provenance of an
   * act that read it must name those commits and no others. Asking
   * `activeFilterCommits` for everything would credit a brush on a third table
   * the analysis never saw.
   */
  private filterCommitsOn(table: string): string[] {
    return [...this.activeFilterCommits].filter(([from]) => this.clauseReaches(from, table)).map(([, commit]) => commit);
  }

  /** The selection commits that shaped the RELATED tables an act read — deduped, in table order. Both doors (`declareAnalysis`, `replay`) ask it. */
  private relatedSelectionCommitIds(related: RelatedRows): string[] {
    return [...new Set(Object.keys(related).flatMap((table) => this.filterCommitsOn(table)))];
  }

  /**
   * Rows under the current selection (across all views). A pure best-effort
   * PROJECTION: a rejecting backend yields `[]` (the authoritative
   * `needs-backend-data` gap is filed at the request boundary, not here — a
   * projection called by `overview()` must not spam the ledger).
   */
  async selectedRows(table = this.defaultTable): Promise<readonly Row[]> {
    const rows = await this.allRows(table, await this.clausesOn(table));
    return 'rejected' in rows ? [] : rows;
  }

  clausesFor(viewId: string): readonly ReachingClause[] {
    const graph = this.currentGraph();
    return this.labelledFrom(clausesReaching({ viewId, graph, live: this.activeFilters, cleared: this.clearedFilters, travelled: this.travelledSets(graph) }));
  }

  /**
   * THE ONE PLACE A REACHING CLAUSE IS GIVEN THE NAME OF THE VIEW IT CAME FROM
   * (`ReachingClause.fromLabel`, whose WHY states the law and the order).
   *
   * The reaching list is built in TWO places — `clausesReaching` answers what
   * the GRAPH sends one consumer, and `viewClauses`' no-view branch builds the
   * whole-dashboard truth from every live clause — so both pass through here
   * and neither resolves a label of its own. `clausesReaching` could not do it
   * anyway: it is a pure function of the graph and the fold, and a declared
   * label is a fact about the MAP.
   *
   * The clause objects are already this consumer's own copies (`copyClause`),
   * so stamping the label on a shallow copy adds no second leak.
   */
  private labelledFrom(clauses: readonly ReachingClause[]): ReachingClause[] {
    return clauses.map((c) => {
      const label = labelAt(this.runtime.views, c.from); // the ONE resolver of an address and the ONE fallback order (`./layers.ts` · labelAt)
      // no label = the clause is handed on UNTOUCHED, so a def that declares none answers exactly as it did before the field existed
      return label === undefined ? c : { ...c, fromLabel: label };
    });
  }

  // ── a clause travels a relation (`./README.md`, "A clause travels a relation") ──

  /**
   * THE LIVE TRAVELLED SETS — source address → what its clause became at each
   * consumer — DERIVED at the cursor from the records of the LIVE commits
   * ({@link travelOf}), so the sets are the cursor's exactly as the clauses
   * are: a seek rebuilds the two commit maps and the link graph
   * (`rebuildFold`), and this reads them. A live source answers from its
   * landing commit (`activeFilterCommits`); a cleared one an edge may still
   * `leave` in force answers from the commit that landed the remembered clause
   * (`ClearedSelection.landedBy`). A commit with no record — a source whose
   * table no relation touches — has no near values, so only a walk can travel.
   *
   * WORKED OUT ONCE PER POSITION: every `clausesFor` reads it (the overview
   * once per chart), so the answer is kept under `./travelPosition.ts`'s key —
   * every input it depends on, never the moment a selection landed — and the
   * graph's edges are walked once, grouped by source, rather than once per
   * consumer and source.
   */
  private travelledSets(graph: LinkGraph): TravelledSets {
    if (this.runtime.relations.length === 0) return NO_TRAVEL; // no relation declared: no edge carries `via` (`currentGraph` writes it from these alone), so nothing travels
    const extents = this.extentsHere(); // the rows this position names: its commit's stamp, or every landed row at the head
    const key = this.positionKey(extents);
    if (this.travelMemo?.key === key) return this.travelMemo.sets;
    const bySource = new Map<string, LinkGraph['edges'][number][]>(); // only an edge that carries a relation and reaches can travel (`travelOf`'s own first test)
    for (const e of graph.edges) {
      if (e.via === undefined || e.response === 'none') continue;
      const edges = bySource.get(e.source);
      if (edges === undefined) bySource.set(e.source, [e]);
      else edges.push(e);
    }
    const out = new Map<string, Readonly<Record<string, TravelledClause>>>();
    let reach: ReachAt | undefined;
    const reachAt = (): ReachAt => (reach ??= this.tableReachAt()); // read once, and only if an edge asks
    const take = (from: string, commitId: string, clause: PredicateClause): void => {
      const edges = bySource.get(from);
      if (edges === undefined) return;
      /* v8 ignore next -- an edge that carries `via` leaves a table a relation touches, and every landing there holds a record (`foldTravel`, written by the probe doors and by a replay before any read); a missing one would read as no near values, never a throw */
      const sets = this.travelOf(from, clause, this.travelledByCommit.get(commitId)?.near ?? NO_NEAR_FOLDS, { edges, reach: reachAt, extents });
      if (Object.keys(sets).length > 0) out.set(from, sets);
    };
    for (const [from, commitId] of this.activeFilterCommits) take(from, commitId, this.activeFilters.get(from)!); // the two live maps are written together
    for (const [from, rec] of this.clearedFilters) take(from, rec.landedBy, rec.clause);
    this.travelMemo = { key, sets: out };
    return out;
  }

  /**
   * Every input one position's derived answers depend on, as one key
   * (`./travelPosition.ts`). The extents are not a function of the cursor
   * alone: the same commit reads with no extents as the head and with its
   * stamp behind it. They add nothing the key lacks, though: a cursor turns
   * from the head into a commit behind it, or back, only through a door that
   * rebuilds the fold (a seek, a discard, a path switch, a new path), and every
   * rebuild moves `writes` (`rebuildFold`); an act moves the cursor itself.
   * That is why a mutant that drops them from the key survives.
   */
  private positionKey(extents = this.extentsHere()): string {
    return travelPositionKey({
      cursor: this._cursor,
      extents,
      links: this.activeLinkCommits.values(),
      live: this.activeFilterCommits.entries(),
      cleared: [...this.clearedFilters].map(([from, rec]) => [from, rec.landedBy] as const),
      versions: this.versionsNow(),
      writes: this.travelWrites,
    });
  }

  /** Write one {@link TravelRecord}, and count the write — a position's kept travel is keyed by the count ({@link travelledSets}). */
  private noteTravel(commitId: string, record: TravelRecord): void {
    this.travelledByCommit.set(commitId, record);
    this.travelWrites += 1;
  }

  /** Every declared table's data version now — `null` for one with no source (inline rows never move). The stamp a {@link TravelRecord} is folded at. */
  private versionsNow(): Readonly<Record<string, string | null>> {
    return Object.fromEntries(this.runtime.tables.map((t) => [t, this.sourceVersion(t)] as const));
  }

  /**
   * THE TRAVEL — what `clause`, landed at `from`, becomes at every consumer it
   * reaches whose table LACKS a column the clause names but is JOINED to the
   * source's by a declared relation ({@link TravelledClause}; `./README.md`,
   * "A clause travels a relation"). The relation is the permission AND the
   * join — the same law `../analysis/bringOver.ts` applies to a bring-over.
   *
   * THE STRATEGY IS PER CLAUSE KIND. A point, interval, match or cell clause
   * travels by SEMI-JOIN ({@link travelBySemiJoin}): the engine that holds the
   * source's rows folds it to the relation's near values, and it arrives as a
   * `match` on the far column. A neighbourhood clause travels by IDENTITY
   * ({@link travelByIdentity}): its `ids` are already keys of the far table —
   * the walk recorded them — so it arrives as `far IN ids` with no engine ask.
   * A walk is never semi-joined (the arm says why).
   *
   * The gates both arms share, per edge out of `from` at the cursor: it
   * carries `LinkEdge.via`, reaches (a response other than `none`), renamed
   * NONE of the clause's fields (a `mapping` is the author's aim, and the aim
   * stands hit or miss — `viewClauses`'s own law), and the consumer's table
   * lacks one of the clause's columns by the ONE knowledge every synchronous
   * judge reads (`tableReachAt` · `columnStanding` = `absent`; `undeclared` is
   * ignorance, and ignorance travels nothing). A consumer whose table has
   * every column takes the direct path (no set); one the arm declines keeps
   * the narrowed reading it has today. Never a throw out of a door.
   *
   * A relation joining a table to itself is never on an edge's `via`
   * (`../links/reach.ts` · `relationPath`), so a relation here always has one
   * end on the source's table and one on the consumer's (`relationEnds`).
   *
   * SYNCHRONOUS, and read at the cursor every time: the engine's part (the near
   * values, `near`) was folded when the clause landed ({@link foldTravel}) and
   * names no consumer, so nothing here depends on how the session reached this
   * position — a walk and a replay of its log answer alike.
   */
  private travelOf(
    from: string,
    clause: PredicateClause,
    near: ReadonlyMap<string, NearFold | ReadRefusal>,
    at: { readonly edges: LinkGraph['edges']; readonly reach: () => ReachAt; readonly extents: Readonly<Record<string, number>> | undefined },
    note?: (sentence: string) => void,
  ): Record<string, TravelledClause> {
    const sets: Record<string, TravelledClause> = {};
    const sourceTable = this.tableFor(from);
    const fields = clauseFields(clause);
    for (const edge of at.edges) {
      if (edge.source !== from || edge.kind !== clause.kind || edge.via === undefined || edge.response === 'none') continue;
      if (edge.mapping?.some((m) => fields.includes(m.from) && m.to !== m.from) === true) continue; // an aim that was named stands, hit or miss
      const table = this.tableFor(edge.target);
      const reach = at.reach();
      if (!fields.some((f) => columnStanding(table, f, reach) === 'absent')) continue; // the consumer judges the clause itself — the direct path
      const crossing: Crossing = { from, target: edge.target, sourceTable, table, via: edge.via };
      const set = clause.kind === 'neighbourhood' ? this.travelByIdentity(clause, crossing, reach) : this.travelBySemiJoin(clause, crossing, reach, near, at.extents?.[sourceTable], note);
      if (set !== undefined) sets[edge.target] = set;
    }
    return sets;
  }

  /**
   * THE ENGINE'S PART OF A TRAVEL, asked once when a clause lands: for every
   * near column of every relation the source's table has (`nearColumnsOf`,
   * whatever the graph at this moment), the near values its rows hold under the
   * clause ({@link nearValues}) — ONE ask projecting every near column, split
   * into one fold per column, so the values and the count of every column come
   * from the same scan cut at the same extent. A walk asks nothing:
   * it travels by the ids it recorded. WHY every relation and not only the
   * edges in force now: a later `link` commit may add the edge, and the answer
   * at that position must not depend on whether the clause landed before or
   * after it.
   *
   * OVER EVERY ROW THAT HAS LANDED on a table no commit stamps. On a stamped
   * table (a `growing` source, which only appends) `grow` says how far: the
   * fold is folded up to `to` — the rows the furthest position where the
   * clause is in force names — EXTENDING `prev` rather than starting again,
   * and keeps the count at each of `marks` (`./nearFold.ts` · `foldGrown`); a
   * read at a position takes the rows that position names (`nearAt`). So the
   * travel at a position is a function of the record and the rows: a row that
   * arrives after the selection landed travels for it from the first position
   * whose extent holds it, and the walk, a seek and a replay of the log agree.
   */
  private async foldTravel(from: string, clause: PredicateClause, grow?: { readonly prev?: TravelRecord; readonly to: number; readonly marks: readonly number[] }): Promise<TravelRecord> {
    const at = this.versionsNow();
    const table = this.tableFor(from);
    const columns = clause.kind === 'neighbourhood' ? [] : nearColumnsOf(this.runtime.relations, table);
    if (columns.length === 0) return { at, near: new Map() };
    return { at, near: await this.nearValues(table, clause, columns, grow) };
  }

  /**
   * THE SEMI-JOIN ARM — a point, interval, match or cell clause. The FIRST
   * relation on the edge whose far column the consumer's table HAS is
   * travelled. Its near column's values were folded when the clause landed
   * ({@link foldTravel}: `evaluate(source, clause, { columns: [near] })`, once
   * per near column, through the same door every read takes) — the rows' near
   * values, deduplicated, are the far column's IN-list; the engine's own
   * `count` rides as `via.rows`. No listed relation end the table has:
   * nothing, and the narrowed reading stands.
   *
   * A REJECTION OR A THROW from the engine leaves that consumer's set absent
   * — the narrowed reading stands, the chip still says "filtered nothing"
   * with its reason unchanged (omit, never deny) — and is said through `note`
   * when the caller gave one (the probe doors file it beside the act, which
   * still lands; a read gives none, since a projection does not spend the
   * ledger).
   */
  private travelBySemiJoin(
    clause: PredicateClause,
    x: Crossing,
    reach: ReachAt,
    nearFolds: ReadonlyMap<string, NearFold | ReadRefusal>,
    extent: number | undefined,
    note?: (sentence: string) => void,
  ): TravelledClause | undefined {
    const relation = x.via.find((r) => columnStanding(x.table, relationEnds(r, x.sourceTable).far, reach) === 'present');
    if (relation === undefined) return undefined; // no listed relation end this table has — the narrowed reading stands
    const { near, far } = relationEnds(relation, x.sourceTable);
    const folded = nearFolds.get(near);
    /* v8 ignore next -- every landing on a table a relation touches holds a fold for each of its near columns (`foldTravel`, written by the probe doors and by a replay), and a relation on `via` is one of them */
    if (folded === undefined) return undefined;
    if ('rejected' in folded) {
      note?.(`the ${clause.kind} on "${x.from}" could not travel ${relationEdgeId(relation.from, relation.to)} to "${x.target}" — ${folded.rejected}`);
      return undefined;
    }
    const here = nearAt(folded, extent); // the rows THIS position names (`./nearFold.ts`)
    return { clause: { kind: 'match', field: far, values: here.values }, via: this.viaOf([relation], here.rows) };
  }

  /**
   * THE IDENTITY ARM — a neighbourhood clause. Its `ids` are ALREADY keys of
   * the far table: the walk was taken over the edge two declared relations
   * make (`../def/relations.ts` · `neighbourhoodEndpoints`, law 7) and
   * RECORDED the node keys it reached, so the consumer receives `far IN ids`
   * with NO engine ask — `nearValues` is never called here. The condition is
   * law 7's own reading: the relations FROM the source table on the clause's
   * two endpoint columns both sit on this edge (both point at the consumer's
   * table), and their far column — the consumer's declared key, which is the
   * one column a relation may point at (`judgeTo`) — is on the table's own
   * list. `via.path` names both relations in declaration order; `via.rows`
   * is the recorded set's size — nothing was asked, so there is no count but
   * that.
   *
   * Where the condition fails — an endpoint with no relation onto this table
   * (a third table joined by one end), or a key the rows never carried (an
   * empty landing) — the narrowed reading stands. A walk is NEVER
   * semi-joined: a semi-join would re-derive from today's rows the set the
   * walk recorded, and truncate it to ONE endpoint — a node only ever a
   * target is dropped, and the consumer's clause is no longer a walk, so the
   * nodes lose their seed focus (the finding that made this an arm).
   */
  private travelByIdentity(clause: NeighbourhoodClause, x: Crossing, reach: ReachAt): TravelledClause | undefined {
    const path = x.via.filter((r) => r.from.table === x.sourceTable && clause.fields.includes(r.from.column)); // law 7's pair, in declaration order
    if (path.length !== 2) return undefined; // an endpoint with no relation onto this table — the narrowed reading stands
    // both relations point at the consumer's declared key (`../def/relations.ts` · `judgeTo`: a relation points at an
    // identity) — path[1]'s far column is provably path[0]'s too, so there is no second column to guard against; the
    // def door owns this question and this arm trusts it, undefended, on purpose
    const far = path[0]!.to.column;
    if (columnStanding(x.table, far, reach) !== 'present') return undefined; // a key the rows never carried — the narrowed reading stands
    return { clause: { kind: 'match', field: far, values: [...clause.ids] }, via: this.viaOf(path, clause.ids.length) };
  }

  /**
   * The {@link ClauseVia} for a travelled path: the relations, their declared
   * words, the rows. `label` is the declaration's own (`RelationDecl.label`,
   * found end for end — `sameRelation`): the one relation's when the path is
   * one, and for a walk's pair both labels in path order, joined as the path
   * itself is spelled (`, `) — present only when EVERY relation on the path
   * declares one. Never invented, and never half-said: a pair with one label
   * is spelled by its relation ids, which the chip and the Sheet already do.
   */
  private viaOf(path: readonly ReachRelation[], rows: number): ClauseVia {
    const labels = path.map((hop) => this.runtime.relations.find((r) => sameRelation(r, hop))?.label);
    const label = labels.every((l) => l !== undefined) ? labels.join(', ') : undefined;
    return { path, ...(label !== undefined ? { label } : {}), rows };
  }

  /**
   * The distinct values of each of `nears` over `table`'s rows under `clause` —
   * ONE engine ask with every near column projected, through the same door
   * every read takes (`ask`, so a derived source table answers under its act's
   * slot). A `null`/`undefined` near value is dropped: a null key joins
   * nothing, and SQL's `IN (NULL)` is never true.
   *
   * WHEN THE JOINT ASK IS REFUSED (or throws), each near column is asked on its
   * own, so each relation gets the answer it would get alone: one absent near
   * column (a formula not landed yet) is refused in the engine's words naming
   * it, and every other relation still travels. WHY not project only the
   * columns the table "has": the engine is the judge of what it can project
   * (the memory engine reads column names off its rows, so a declared column
   * the rows lack is refused there), and a guess made beside it could differ
   * from its answer. The extra asks are paid only when the joint one fails.
   */
  private async nearValues(table: string, clause: PredicateClause, nears: readonly string[], grow?: { readonly prev?: TravelRecord; readonly to: number; readonly marks: readonly number[] }): Promise<Map<string, NearFold | ReadRefusal>> {
    const provider = this.providerOf(table);
    /* v8 ignore next -- the act's own door read this table's columns through the same provider a moment ago (`effectiveColumnsOf`), so it resolves here too */
    if (provider === undefined) return new Map(nears.map((near) => [near, { rejected: `no provider for table "${table}"` }] as const));
    const joint = await this.nearScan(table, provider, clause, nears, grow);
    if (!('rejected' in joint) || nears.length === 1) return 'rejected' in joint ? new Map([[nears[0]!, joint]]) : joint;
    const out = new Map<string, NearFold | ReadRefusal>();
    for (const near of nears) {
      const alone = await this.nearScan(table, provider, clause, [near], grow);
      out.set(near, 'rejected' in alone ? alone : alone.get(near)!);
    }
    return out;
  }

  /** One engine ask projecting `nears`, folded per column — or the engine's refusal (or throw) in its own words, never thrown on. Every column's values and the count come from this one scan. */
  private async nearScan(table: string, provider: DataProvider, clause: PredicateClause, nears: readonly string[], grow?: { readonly prev?: TravelRecord; readonly to: number; readonly marks: readonly number[] }): Promise<Map<string, NearFold> | ReadRefusal> {
    let res: EvaluateResult | DataProviderRejection;
    try {
      // every landed row, never the cursor's extent (`ask`); on a stamped table the rows below `grow.to`, each with its position — read once, never kept
      res = await this.ask(table, provider, [clause], { mode: 'rows', columns: [...nears], ...(grow === undefined ? { extent: undefined } : { extent: grow.to, indices: true }) });
    } catch (error) {
      return { rejected: `the ${provider.engine} engine threw: ${messageOf(error)}` };
    }
    /* v8 ignore next -- every provider's reject() (memory/wasm/server, src/data/*Provider.ts) always supplies a `detail`; `res.reason` fallback is unreachable via the public API */
    if (isRejection(res)) return { rejected: res.detail ?? res.reason, rejection: res };
    /* v8 ignore next -- the ask is `{ mode: 'rows' }`, and every shipped provider sets `.rows` in that mode; the `?? []` fallback is unreachable via the public API */
    const rows = res.rows ?? [];
    const out = new Map<string, NearFold>();
    for (const near of nears) {
      /* v8 ignore next -- asked with `indices: true`, every shipped provider answers them (`../data/types.ts` · `EvaluateResult.indices`); without them the fold is the plain one, read whole at every position, never a throw */
      if (grow !== undefined && res.indices !== undefined) {
        const prev = grow.prev?.near.get(near);
        out.set(near, foldGrown(prev === undefined || 'rejected' in prev ? undefined : prev, { at: res.indices, values: rows.map((r) => cellOf(r, near)) }, grow.to, grow.marks));
        continue;
      }
      const values = new Set<unknown>();
      for (const row of rows) {
        const v = cellOf(row, near);
        if (v !== null && v !== undefined) values.add(v);
      }
      out.set(near, { values: [...values], rows: res.count });
    }
    return out;
  }

  /**
   * FOLD AGAIN WHAT THE ROWS MOVED FROM UNDER: every live commit
   * ({@link travelledSets}'s own two lists) whose record is missing (a replayed
   * selection on a table no relation touches: nothing to ask) or was folded at
   * data versions that have since moved (a re-land through the refresh door,
   * `../def/buildDashboard.ts` · `refresh`, which bumps
   * `sources[table].version`) is folded again, now. Called by the
   * doors that can ask an engine — `overview`, the read door `viewClauses`,
   * and every probe door before its own travel ({@link travelFor}) — and never
   * by a synchronous read: `clausesFor` and `why()` serve the record as it
   * stands, which is the window `./README.md` states. WHY a version stamp and
   * not a registry of open sessions the refresh door would call: the dashboard
   * keeps none (`createSession` returns and forgets), and the version is
   * already the one fact a re-land moves and every read door already reads
   * (`viewClauses` · `version-moved`). Notes nothing: a fold at a read door is
   * a projection, and a projection does not spend the ledger.
   */
  private async retravelStale(forAct?: string): Promise<void> {
    const now = this.versionsNow();
    const stale = (commitId: string): boolean => {
      const rec = this.travelledByCommit.get(commitId);
      return rec === undefined || Object.keys(now).some((t) => rec.at[t] !== now[t]);
    };
    const live: (readonly [from: string, commitId: string, clause: PredicateClause])[] = [];
    for (const [from, commitId] of this.activeFilterCommits) live.push([from, commitId, this.activeFilters.get(from)!]); // the two live maps are written together
    for (const [from, rec] of this.clearedFilters) live.push([from, rec.landedBy, rec.clause]);
    for (const [from, commitId, clause] of live) {
      const table = this.tableFor(from);
      const landed = this.landedRows(table);
      if (landed === undefined) {
        if (stale(commitId)) this.noteTravel(commitId, await this.foldTravel(from, clause));
        continue;
      }
      // a stamped source only appends: extend the fold, or fold it again (`./nearFold.ts` · `growStep`). An act's door
      // reads for the commit it is about to land — the head, stamped with every landed row — not for the cursor it stands
      // on; the selection its own view holds is not read there (the act replaces it), so it is not folded that far
      if (from === forAct) continue;
      const rec = this.travelledByCommit.get(commitId);
      const step = growStep(rec, now, forAct !== undefined ? landed : (this.extentHere(table) ?? landed));
      if (step.kind === 'skip') continue;
      const marks = [...this.stampsSince(commitId, table), ...step.marks];
      this.noteTravel(commitId, await this.foldTravel(from, clause, { ...(step.kind === 'extend' ? { prev: rec } : {}), to: step.to, marks }));
    }
  }

  /** How many rows `table`'s stamped source has landed (the stamp a commit made now would carry), or `undefined` for a table no commit stamps. */
  private landedRows(table: string): number | undefined {
    return this.log.stampExtents?.()?.[table];
  }

  /** The extents stamped on the cursor's own lineage from `landing` on: the positions there a fold extended at the cursor keeps a count for. */
  private stampsSince(landing: string, table: string): number[] {
    const path = this.branchPath(this._cursor);
    const from = path.findIndex((r) => r.id === landing);
    const out = new Set<number>();
    for (const r of path.slice(Math.max(from, 0))) {
      const e = r.extents?.[table];
      if (e !== undefined) out.add(e);
    }
    return [...out];
  }

  /** One record's effect on the selection its view holds, read exactly as {@link rebuildFold} reads it (`./nearFold.ts` · `extentsInForce`). */
  private selectionStepOf(rec: CommitRecord): readonly SelectionStep[] {
    // an undo or a clear that makes room is quiet: it remembers nothing (`dropSelection`'s rule)
    const kind = rec.cause.revertOf !== undefined || rec.cause.replacedBy !== undefined ? 'quiet' : 'clear';
    const cleared = clearsOf(rec);
    if (cleared.length > 0) return cleared.map((c) => ({ view: c.viewId, kind }));
    if (!this.holdsView(rec.viewId) || RESERVED_PROBE_FIELDS.has(rec.field)) return [];
    if (!isClearedSelection(rec)) return [{ view: rec.viewId, kind: 'land' }];
    return [{ view: rec.viewId, kind }];
  }

  /**
   * A REPLAY FOLDS WHAT THE WALK FOLDED: every selection the log landed on a
   * table a relation touches gets its {@link TravelRecord}, read at its own
   * commit, exactly as the probe door wrote one when the walk landed it — so a
   * seek after an import reads what a seek on the walk reads, with no engine
   * in the room. A clear, an inert commit and a source no relation touches
   * have nothing to ask and are passed over. Notes nothing: a replay re-reads,
   * it does not act.
   *
   * ONE FORWARD PASS, never a seek per landing (a seek rebuilds the whole
   * fold, so a log of N brushes cost N folds of up to N records): every input
   * of the fold is the record's own — its clause (`recordClause`, the lift the
   * fold reads) — except the columns at that commit, which `ask` reads at the
   * cursor; the rows are every landed row (a position reads its own, `nearAt`). So the cursor alone is moved
   * to each landing and the fold maps are not rebuilt; the caller restores
   * the head and its fold (`withPublication`'s `restoreHead`).
   */
  private async foldEveryLanding(records: readonly CommitRecord[]): Promise<void> {
    const landed = this.log.stampExtents?.();
    // on a stamped source, how far each landing is read: the extents of the positions where it is in force
    const inForce = landed === undefined ? undefined : extentsInForce(records, (rec) => this.selectionStepOf(rec), (view) => this.tableFor(view));
    // the folds of THIS pass by their inputs (`travelFoldKey`): at most one per landing, and dropped when the pass returns
    const folded = new Map<string, TravelRecord>();
    for (const rec of records) {
      if (!this.holdsView(rec.viewId) || RESERVED_PROBE_FIELDS.has(rec.field) || isClearedSelection(rec)) continue; // `rebuildFold`'s own test of a landing
      const table = this.tableFor(rec.viewId);
      if (nearColumnsOf(this.runtime.relations, table).length === 0) continue;
      this._cursor = rec.id;
      const rows = landed?.[table];
      const where = rows === undefined ? undefined : inForce!.get(rec.id)!;
      const marks = where === undefined ? [] : [...where.extents];
      // up to the last position where it is in force — every landed row when one of them names none (an older log's commit)
      const grow = where === undefined ? undefined : { to: where.unstamped ? rows! : Math.max(...marks), marks };
      const clause = recordClause(rec);
      const key = travelFoldKey({ table, physical: this.physicalTableOf(table), slots: [...this.derivedAt(table)].map(([name, d]) => [name, d.physical] as const), clause, grow, versions: this.versionsNow() });
      const travel = folded.get(key) ?? (await this.foldTravel(rec.viewId, clause, grow));
      folded.set(key, travel);
      this.noteTravel(rec.id, travel);
    }
  }

  /**
   * The probe doors' one travel step, BEFORE the commit is written: fold again
   * whatever the rows moved from under, then travel THIS clause — so the
   * log's cursor and the sets move together, and `clausesFor` is right the
   * moment the act's promise resolves. A refusal is filed beside the act,
   * which still lands (`needs-backend-data`, the door's own code for an engine
   * that would not answer), never returned as the act's rejection: what could
   * not travel is one consumer's reading, not the gesture.
   */
  private async travelFor(viewId: string, clause: PredicateClause, verb: DispatchVerb): Promise<{ readonly clause: PredicateClause; readonly travel: TravelRecord }> {
    await this.retravelStale(viewId); // the act lands on `viewId`
    const landed = this.landedRows(this.tableFor(viewId)); // the extent the commit this act lands will be stamped with
    const travel = await this.foldTravel(viewId, clause, landed === undefined ? undefined : { to: landed, marks: [] });
    this.travelOf(viewId, clause, travel.near, { edges: this.currentGraph().edges, reach: () => this.tableReachAt(), extents: undefined }, (sentence) => { // only the refusals are read here; the commit this act lands is the head
      this.gapLedger.file('needs-backend-data', verb, sentence, viewId);
    });
    return { clause, travel };
  }

  /**
   * WHOSE EYES, RESOLVED ONCE — the reaching clauses and everything a read
   * needs to be ABOUT them: which table, through which provider, at which
   * version, under which filters, identified by which key.
   *
   * WHY it is one helper and not two copies (R3): `viewQuery` and `findInView`
   * are two questions about the SAME view, and a find that saw one row more
   * than the window would send a person to a row that is not on their screen.
   * Table resolution, the layer/table mismatch, the sort gate and the clause
   * list are therefore answered here, in this order, and each door adds only
   * its own question on top.
   *
   * The refusal it returns is a `ViewQueryResult`'s — every word of it is in
   * `FindInViewResult`'s vocabulary too, so a find can hand it straight back.
   */
  private async viewClauses(query: { readonly table?: string; readonly viewId?: string | null; readonly sort?: readonly SortSpec[] }, columnsOf = (table: string) => this.effectiveColumnsOf(table)): Promise<ViewReach | ViewReachRefused> {
    // a layer address defaults to the layer's own table — the window a layer draws is a window on what it reads.
    // `viewId: null` names no consumer at all, so it defaults the table the same way an absent one does.
    const table = query.table ?? (query.viewId === undefined || query.viewId === null ? this.defaultTable : this.tableFor(query.viewId));
    // AT THE CURSOR, not in the def: a derived table is readable on the branch
    // whose act cut it and nowhere else, so seeking past that act makes the name
    // stop being a table — and the sentence has to say the tables HERE, or a
    // reader is sent to look for a declaration that never existed.
    const here = this.tablesAt();
    if (!here.includes(table)) return { ok: false, reason: 'unknown-table', rejected: `no table "${table}" here — the tables at this point are ${here.join(', ')}` };
    if (query.viewId !== undefined && query.viewId !== null && !this.holdsView(query.viewId)) return { ok: false, reason: 'unknown-view', rejected: `no declared view "${query.viewId}" — the views are ${[...this.runtime.views.keys()].join(', ')}` };
    // a FRAME reads no rows itself (`LinkView.frame`, ../def/README.md law 6a): a window asked at its bare address would be
    // served over the DEFAULT table — rows the frame never draws — so it is refused by name, with the addresses that read,
    // in the emission door's own words (`probeGuard`): the map decides once, and both doors say the same sentence.
    const frame = query.viewId === undefined || query.viewId === null ? undefined : this.frameOf(query.viewId);
    if (frame !== undefined) return { ok: false, reason: 'frame', rejected: `view "${query.viewId}" reads only through its layers — a window is read under one of them: ${frame.join(', ')}` };
    // an address and a table that disagree are two answers to one question: a layer is gated on ITS table (../def/README.md, "Layers"), so serving the
    // other table's rows under the layer's address would be a second resolver of the address — refused by name instead, saying which two tables disagree
    const place = query.viewId === undefined || query.viewId === null ? undefined : this.placeOf(query.viewId);
    if (place?.layer !== undefined && query.table !== undefined && query.table !== place.layer.table) {
      return { ok: false, reason: 'table-mismatch', rejected: `layer "${query.viewId}" reads table "${place.layer.table}", not "${query.table}" — ask for its window without a table, or ask table "${query.table}" without the layer` };
    }
    const provider = this.providerOf(table);
    // the version is read in the SAME instant as the provider, and checked again after the rows: a refresh landing anywhere in between is a moved version, never a misdated window
    const version = this.sourceVersion(table);
    /* v8 ignore next -- every declared table resolves a provider (the def validator refuses an unknown engine; the stubs are providers too) */
    if (!provider) return { ok: false, reason: 'engine', rejected: `no provider for table "${table}"` };
    const sorted = query.sort !== undefined && query.sort.length > 0;
    if (sorted && provider.capabilities.canSort !== true) return { ok: false, reason: 'unsupported-sort', rejected: `the ${provider.engine} engine cannot sort. Ask for this window without a sort` };
    // a travelled set the rows moved from under is folded again here, where an engine can be asked, before the
    // consumer's clauses are read (`retravelStale`) — a window never judges a set folded over rows that are gone
    await this.retravelStale();
    // whose eyes: a view sees what reaches it; no view = the whole-dashboard truth, every live clause filtering
    // (what selectedRowCount counts); an EXPLICIT null = nobody's clause — the table as it stands, which is what
    // a fixed axis is folded from (`ChannelResolution.basis: 'table'`).
    const clauses: ReachingClause[] =
      query.viewId === null
        ? []
        : query.viewId === undefined
          ? // the SAME filler as the per-view branch (`labelledFrom`) — the whole-dashboard truth names its views the way a person knows them too
            this.labelledFrom([...this.activeFilters].filter(([from]) => this.clauseReaches(from, table)).map(([from, clause]) => ({ from, clause: copyClause(clause), response: 'filter' as const })))
          : [...this.clausesFor(query.viewId)];
    // LAW 2 AT THE READ DOOR, from the ONE owner (`./clausesReaching.ts`): a
    // clause this table cannot judge filtered nothing, and is REPORTED with its
    // reason rather than dropped (law 3 — `ReachingClause.narrowed`). It is
    // applied here and not in `clausesFor`, because `clausesFor` answers what
    // the GRAPH sends (a pure function of the graph and the fold) while
    // judgeability is a fact about the TABLE that only an engine can state.
    // Both read doors take it from here, so a window and a find can never
    // disagree about which clauses shaped the rows they answered with.
    const columns = await columnsOf(table); // the overview's counts read it once per table and version (`./rowCount.ts`)
    // an engine that could not DESCRIBE the table proves nothing about what it
    // lacks: nothing is narrowed on that ignorance, and the door below refuses
    // the read by name instead.
    const judged = 'rejected' in columns ? clauses : narrowToJudgeable(clauses, table, new Set(columns.map((c) => c.name)));
    // AN AIM THAT MISSED IS NOT AN ACCIDENT: a clause narrowed on a column an
    // edge's MAPPING named by hand (`ReachingClause.mappedFields`) is an author
    // error — the def door already refuses this by name wherever the target's
    // columns are declared (`../links/validate.ts`), but a mapping onto a
    // column only known once the table is BUILT (no static `columns`, an
    // act-minted table) is not knowable there, and used to refuse the whole
    // window until this packet started narrowing every miss alike. Restoring
    // the refusal HERE (and only here — `clausesOn`'s narrowing stays
    // universal, since it is what stops one bad edge from taking down
    // `overview`/`selectedRows` on every unrelated table) keeps that promise
    // for the one read the broken edge actually targets.
    for (const c of judged) {
      if (c.narrowed === undefined) continue;
      const column = c.narrowed.column; // captured outside the closure below, so no clause reads `c.narrowed!` twice to satisfy it
      const bad = c.mappedFields?.find((m) => m.to === column);
      if (bad === undefined) continue; // narrowed, but unaimed — law 2/3's ordinary narrowing stands
      // the ONE sentence a mapped miss is refused in, whichever door catches it (`../links/reach.ts`)
      return { ok: false, reason: 'engine', engineReason: 'unknown-column', rejected: unmappedColumnWords(c.from, table, bad) };
    }
    const filters = judged.filter((c) => c.response === 'filter' && c.narrowed === undefined).map((c) => c.clause);
    const key = this.keyOf(table); // the table is readable here: it has a def row or an act's minted key
    return { ok: true, table, provider, version, sorted, columns, clauses: judged, filters, ...(key !== undefined ? { key } : {}) };
  }

  async viewQuery(query: ViewQuery = {}): Promise<ViewQueryResult> {
    return settleViewQuery(this, query, this.windowOf(query, []));
  }

  /**
   * THE ONE WINDOW READ: `viewQuery`'s whole path — whose eyes, the version read
   * beside the rows and checked after them, the ids a window names rows by, and
   * what it could not judge — with `also` ANDed onto the clauses that reach.
   * `viewQuery` asks it with none; `savedRows` with a saved picture's own
   * conditions. Both use this same window reader.
   */
  private async windowOf(query: ViewQuery, also: readonly PredicateClause[], stood?: RowsStanding): Promise<ViewQueryResult> {
    const reach = await this.viewClauses(query);
    if (!reach.ok) return reach;
    const { table, provider, version, sorted, clauses, key } = reach;
    const filters = [...reach.filters, ...also];
    let columns = query.columns;
    if (columns === undefined) {
      // the SAME reading the clauses were judged against (`ViewReach.columns`) — never a second one
      if ('rejected' in reach.columns) return { ok: false, reason: 'no-columns', rejected: reach.columns.rejected };
      columns = reach.columns.map((c) => c.name);
    }
    if (key !== undefined && !columns.includes(key)) columns = [...columns, key]; // identity rides every window
    const cursor = this._cursor;
    // a moment's read (`stood`): the rows picked for nobody are the rows its commit stood on; a view's window counts what
    // it draws of them now — the rows both then and at the cursor (an extent is a prefix, so the narrower one is both)
    const extent = stood === undefined ? undefined : query.viewId === null ? stood.extent : narrowerExtent(stood.extent, this.extentHere(table));
    const res = await this.ask(table, provider, filters, {
      ...(stood !== undefined ? { extent } : {}),
      mode: 'rows',
      columns,
      indices: true,
      offset: query.offset ?? 0,
      limit: query.limit ?? VIEW_QUERY_DEFAULT_LIMIT,
      ...(sorted ? { sort: query.sort } : {}),
    });
    if (isRejection(res)) {
      /* v8 ignore next -- every provider's reject() supplies a `detail`; the `reason` fallback is unreachable through the public engines */
      let rejected = res.detail ?? res.reason;
      // a column a link's mapping invented is the link's doing — say so, or the person cannot find it (judged against the table's own columns, never the projection)
      if (res.reason === 'unknown-column') {
        const own = await this.columnsOf(table);
        // by the names a link's mapping speaks: a derived column's store slot is
        // spelled by its act, and a mapping never names it that way
        const spelling = this.runtime.derived.logicalByPhysical(table);
        /* v8 ignore next -- the engine just named a column it lacks, so it can list the ones it has; the rejected arm keeps the type honest */
        const has = new Set('rejected' in own ? [] : own.map((c) => spelling.get(c.name) ?? c.name));
        // `viewId: null` names no consumer, so no mapping reaches it and nothing was invented on its behalf
        const invented = mappingsInto(this.currentGraph(), query.viewId ?? undefined).filter((m) => !has.has(m.to));
        if (invented.length > 0) rejected += ` — ${invented.map((m) => `the link from ${m.from} maps ${m.field} → ${m.to}`).join('; ')}`;
      }
      return { ok: false, reason: 'engine', engineReason: res.reason, rejected };
    }
    const after = this.sourceVersion(table);
    if (after !== version) return { ok: false, reason: 'version-moved', rejected: `table "${table}" was refreshed while the window was read — ask again` };
    /* v8 ignore next -- rows mode always sets `rows` on the memory engine, the only engine that answers today */
    const rows = res.rows ?? [];
    /* v8 ignore next -- `indices: true` always sets `indices` on the memory engine, the only engine that answers today */
    const indices = res.indices ?? [];
    const rowIds = rows.map((row, i) => rowIdOf(key, version, row, indices[i]));
    // behind the head over replaced data these are today's rows: said, never hidden — about the CURSOR, so a moment's
    // read (judged at its own commit before it was asked) never carries it
    const unread = stood !== undefined ? [] : this.position.unreadBy(table, clauses);
    /* v8 ignore next -- an offset is always sent, so `start` is always answered */
    return { ok: true, columns, rows, rowIds, positional: key === undefined, ...(key !== undefined ? { key } : {}), count: res.count, start: res.start ?? 0, version, cursor, clauses, ...(unread.length > 0 ? { notJudged: unread } : {}) };
  }

  async countMark(query: MarkQuery): Promise<MarkCountResult> {
    // the caller's object is read as plain own data, each field once: a getter is not run, and a throw is a refusal
    const asked = markQueryOf(query);
    if ('rejected' in asked) return { ok: false, reason: asked.reason, rejected: asked.rejected };
    const { viewId, field, value } = asked;
    if (!this.holdsView(viewId)) {
      const nearest = this.nearestViews(viewId);
      return { ok: false, reason: 'unknown-view', rejected: `no declared view "${viewId}"`, ...(nearest.length > 0 ? { nearest } : {}) };
    }
    const reach = await this.viewClauses({ viewId });
    if (!reach.ok) return { ok: false, reason: reach.reason, rejected: reach.rejected };
    const { table, provider, version, clauses, filters, columns } = reach;
    // a column the table does not have is said, with the closest ones — never counted as a clause nothing answers
    const column = 'rejected' in columns ? undefined : columns.find((c) => c.name === field);
    if (!('rejected' in columns) && column === undefined) {
      const nearest = this.nearestColumns(field, table, columns);
      return { ok: false, reason: 'unknown-field', rejected: `no column "${field}" in table "${table}"`, ...(nearest.length > 0 ? { nearest } : {}) };
    }
    // a value the column cannot hold is refused in the words a select of it is refused in (one owner, `../encoding/frame.ts`)
    const scale = column === undefined ? undefined : frameScaleOf(column.type);
    const unaddressable = unaddressableClause('point', value, scale);
    if (unaddressable !== null) return { ok: false, reason: 'unaddressable-value', rejected: unaddressableValueRefusal(`view "${viewId}"`, field, 'point', scale!, unaddressable.delivered) };
    const base = { ok: true as const, viewId, table };
    // behind the head over replaced rows, a count would be today's rows under that position's clauses: said, never served
    const unread = this.position.unreadBy(table, clauses);
    if (unread.length > 0) return { ...base, notJudged: unread };
    const mark: PredicateClause = { kind: 'match', field, values: [value] };
    const [rows, of] = await Promise.all([
      this.ask(table, provider, [...filters, mark], { mode: 'count' }),
      this.ask(table, provider, filters, { mode: 'count' }),
    ]);
    // the version law of every window: a refresh while the counts were out makes them counts of rows that are gone
    if (this.sourceVersion(table) !== version) return { ok: false, reason: 'version-moved', rejected: `table "${table}" was refreshed while the mark was counted — ask again` };
    if (isRejection(rows) || isRejection(of)) return { ...base, notJudged: 'count-refused' };
    return { ...base, rows: rows.count, of: of.count };
  }

  async countRows(query: RowsQuery): Promise<RowsCountResult> {
    // read as `countMark` reads its query: plain own data, each field once, no getter run
    const asked = rowsQueryOf(query);
    if ('rejected' in asked) return { ok: false, reason: asked.reason, rejected: asked.rejected };
    const { viewId, field } = asked;
    if (!this.holdsView(viewId)) {
      const nearest = this.nearestViews(viewId);
      return { ok: false, reason: 'unknown-view', rejected: `no declared view "${viewId}"`, ...(nearest.length > 0 ? { nearest } : {}) };
    }
    const reach = await this.viewClauses({ viewId });
    if (!reach.ok) return { ok: false, reason: reach.reason, rejected: reach.rejected };
    const { table, provider, version, clauses, filters, columns } = reach;
    if (field !== undefined && !('rejected' in columns) && !columns.some((c) => c.name === field)) {
      const nearest = this.nearestColumns(field, table, columns);
      return { ok: false, reason: 'unknown-field', rejected: `no column "${field}" in table "${table}"`, ...(nearest.length > 0 ? { nearest } : {}) };
    }
    const base = { ok: true as const, viewId, table };
    const unread = this.position.unreadBy(table, clauses);
    if (unread.length > 0) return { ...base, notJudged: unread };
    const moved = (): RowsCountResult => ({ ok: false, reason: 'version-moved', rejected: `table "${table}" was refreshed while the rows were counted — ask again` });
    // a whole view is one engine count
    if (field === undefined) {
      const of = await this.ask(table, provider, filters, { mode: 'count' });
      if (this.sourceVersion(table) !== version) return moved();
      return isRejection(of) ? { ...base, notJudged: 'count-refused' } : { ...base, rows: of.count, of: of.count };
    }
    // a cell holds a value by the library's one rule (`holdsValue`: null, a missing cell, NaN and an invalid Date hold
    // none). An engine that runs SQL landed NaN and an invalid Date as NULL (`../data/landing.ts`), so two counts, the
    // second under the IS NULL point, are that rule there, and no cell leaves the engine
    if (provider.capabilities.canEvaluateSQL) {
      const empty: PredicateClause = { kind: 'point', field, value: null };
      const [of, missing] = await Promise.all([this.ask(table, provider, filters, { mode: 'count' }), this.ask(table, provider, [...filters, empty], { mode: 'count' })]);
      if (this.sourceVersion(table) !== version) return moved();
      if (isRejection(of) || isRejection(missing)) return { ...base, notJudged: 'count-refused' };
      return { ...base, rows: of.count - missing.count, of: of.count };
    }
    // elsewhere (the memory engine) a NaN stays in the row and no clause names it: the column's cells are read back,
    // at most COUNT_ROWS_READ_LIMIT of them, and judged one by one. Past the limit, or when the engine hands back fewer
    // cells than it counted, the column is not judged: never a count of part of the rows
    const read = await this.ask(table, provider, filters, { mode: 'rows', columns: [field], limit: COUNT_ROWS_READ_LIMIT });
    if (this.sourceVersion(table) !== version) return moved();
    if (isRejection(read)) return { ...base, notJudged: 'count-refused' };
    const cells = read.rows ?? [];
    const unjudged = (why: string): RowsCountResult => ({ ...base, notJudged: 'over-limit', note: `${why}, so how many hold a value in ${JSON.stringify(field)} was not counted` });
    if (read.count > COUNT_ROWS_READ_LIMIT) return unjudged(`the view keeps ${read.count.toLocaleString('en-US')} rows, past the ${COUNT_ROWS_READ_LIMIT.toLocaleString('en-US')} cells a look at a column reads on this engine`);
    if (cells.length !== read.count) return unjudged(`the engine handed back ${String(cells.length)} of the view's ${String(read.count)} rows`);
    return { ...base, rows: cells.filter((row) => holdsValue(cellOf(row, field))).length, of: read.count };
  }

  async findInView(query: FindQuery): Promise<FindInViewResult> {
    const reach = await this.viewClauses(query);
    if (!reach.ok) return reach;
    const { table, provider, version, sorted, filters, key } = reach;
    // A find is ONE NEW QUESTION ON THE PORT, and not every engine answers it:
    // only the engine can say where the next match is without walking the table,
    // so a session that "helped" by scanning rows itself would be answering a
    // different question at a different cost. Refused in words instead.
    // bound to its provider, so a host's own provider written with `this` still works
    const find = provider.find?.bind(provider);
    if (find === undefined || provider.capabilities.canFind !== true) {
      return { ok: false, reason: 'unsupported-find', rejected: `the ${provider.engine} engine cannot find — filter instead` };
    }
    // where to look: the caller's columns, or the TEXT ones at the cursor — a
    // person typing letters means the columns that hold letters (a number column
    // is searchable as its digits, but only when it is NAMED)
    let columns = query.columns;
    if (columns === undefined) {
      // the SAME reading the clauses were judged against (`ViewReach.columns`) — never a second one
      if ('rejected' in reach.columns) return { ok: false, reason: 'no-columns', rejected: reach.columns.rejected };
      columns = reach.columns.filter((c) => c.type === 'string').map((c) => c.name);
    }
    if (columns.length === 0) {
      return { ok: false, reason: 'no-columns', rejected: `no text column to look in on table "${table}" — name the columns to search` };
    }
    const cursor = this._cursor;
    const res = await this.askFind(table, find, filters, {
      text: query.text,
      columns,
      from: query.from,
      direction: query.direction,
      ...(sorted ? { sort: query.sort } : {}),
    });
    if (isRejection(res)) {
      /* v8 ignore next -- every provider's reject() supplies a `detail`; the `reason` fallback is unreachable through the public engines */
      return { ok: false, reason: 'engine', engineReason: res.reason, rejected: res.detail ?? res.reason };
    }
    // the version law, word for word `viewQuery`'s: a refresh that landed while
    // the engine was answering makes this a position in a table that no longer
    // exists, so it is refused rather than handed over misdated
    const after = this.sourceVersion(table);
    if (after !== version) return { ok: false, reason: 'version-moved', rejected: `table "${table}" was refreshed while the find was answered — ask again` };
    if (res.position === null) return { ok: true, position: null, matches: res.matches, version, cursor };
    // the row identity is minted EXACTLY as a window mints it — the same
    // function, so the two doors cannot drift (`rowIdOf`)
    const rowId = rowIdOf(key, version, res.row, res.index);
    return { ok: true, position: res.position, rowId, ordinal: res.ordinal, matches: res.matches, version, cursor };
  }

  // ── bookmarks: names on moments beside the log ────────────────────────────────────

  bookmarks(): readonly Bookmark[] {
    return [...this.runtime.bookmarks.list].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map((t) => ({ ...t }));
  }

  /** Replace (or, with null, remove) a bookmark by its id — the identity a rename never moves. */
  private replaceBookmark(id: string, next: Bookmark | null): void {
    const store = this.runtime.bookmarks;
    const at = store.list.findIndex((t) => t.id === id);
    if (next === null) store.list.splice(at, 1);
    else store.list[at] = next;
  }

  bookmark(name: string, commitId?: string, as: Actor = 'user', description?: string): BookmarkResult {
    const trimmed = name.trim();
    if (trimmed.length === 0) return { ok: false, rejected: 'a bookmark needs a name' };
    if (trimmed.length > 200) return { ok: false, rejected: 'a bookmark name is at most 200 characters' };
    const target = commitId ?? this._cursor;
    if (target === null) return { ok: false, rejected: 'nothing to bookmark yet — act first' };
    if (!this.log.records.some((r) => r.id === target)) return { ok: false, rejected: `no commit "${target}" in the log` };
    const taken = this.bookmarks().find((t) => t.name === trimmed);
    if (taken !== undefined) return { ok: false, rejected: taken.commitId === target ? `"${trimmed}" already names this moment` : `"${trimmed}" already names #${taken.commitId} — a bookmark is one moment; rename or forget it first` };
    const words = description?.trim();
    if (words !== undefined && words.length > 2000) return { ok: false, rejected: 'a bookmark description is at most 2000 characters' };
    const bookmark: Bookmark = { id: mintRecordId(BOOKMARK_ID_PREFIX, this.runtime.bookmarks), name: trimmed, commitId: target, ...(words !== undefined && words.length > 0 ? { description: words } : {}), by: as, at: new Date().toISOString() };
    this.runtime.bookmarks.list.push(bookmark);
    side(this, as, { kind: 'bookmark', op: 'create', bookmark: bookmark.id, name: bookmark.name });
    return { ok: true, bookmark };
  }

  renameBookmark(from: string, to: string, as: Actor = 'user'): BookmarkResult {
    const next = to.trim();
    if (next.length === 0) return { ok: false, rejected: 'a bookmark needs a name' };
    if (next.length > 200) return { ok: false, rejected: 'a bookmark name is at most 200 characters' };
    const current = this.bookmarks().find((t) => t.name === from);
    if (current === undefined) return { ok: false, rejected: `no bookmark "${from}" — the bookmarks are ${this.bookmarkNames()}` };
    if (next === from) return { ok: true, bookmark: current }; // the name it already has: nothing changed, so no edit is recorded
    if (this.bookmarks().some((t) => t.name === next)) return { ok: false, rejected: `"${next}" is already a bookmark — rename or forget it first` };
    // renaming is free: a note links the bookmark's id, so no link can break — only the words it shows may go stale
    const renamed: Bookmark = { ...current, name: next, editedBy: as, editedAt: new Date().toISOString() };
    this.replaceBookmark(current.id, renamed);
    side(this, as, { kind: 'bookmark', op: 'rename', bookmark: current.id, name: renamed.name });
    return { ok: true, bookmark: renamed };
  }

  describeBookmark(name: string, description: string | null, as: Actor = 'user'): BookmarkResult {
    const current = this.bookmarks().find((t) => t.name === name);
    if (current === undefined) return { ok: false, rejected: `no bookmark "${name}" — the bookmarks are ${this.bookmarkNames()}` };
    const words = description?.trim();
    if (words !== undefined && words.length > 2000) return { ok: false, rejected: 'a bookmark description is at most 2000 characters' };
    const { description: _old, ...rest } = current;
    const next: Bookmark = { ...rest, ...(words !== undefined && words.length > 0 ? { description: words } : {}), editedBy: as, editedAt: new Date().toISOString() };
    this.replaceBookmark(current.id, next);
    side(this, as, { kind: 'bookmark', op: 'describe', bookmark: current.id, name: next.name });
    return { ok: true, bookmark: next };
  }

  forgetBookmark(name: string, as?: Actor): BookmarkResult {
    const current = this.bookmarks().find((t) => t.name === name);
    if (current === undefined) return { ok: false, rejected: `no bookmark "${name}" — the bookmarks are ${this.bookmarkNames()}` };
    // forgetting really would break a link: the words point at this id and nothing would answer
    const linked = this.wordsLinking('bookmark', current.id);
    if (linked.length > 0) return { ok: false, rejected: `"${name}" is linked from ${linked.join(', ')} — change the link in the words first` };
    this.replaceBookmark(current.id, null);
    side(this, as, { kind: 'bookmark', op: 'forget', bookmark: current.id, name: current.name });
    return { ok: true, bookmark: current };
  }

  restoreBookmarks(list: readonly RestorableBookmark[]): RestoreResult {
    const ids = new Set(this.log.records.map((r) => r.id));
    return restoreBookmarksInto(this.runtime.bookmarks, list, this.runtime.commitIds, (id) => ids.has(id));
  }

  private bookmarkNames(): string {
    return this.bookmarks().map(b => `"${b.name}"`).join(', ') || 'none';
  }

  // ── saved selections: saved logic beside the log ─────────────────────────────

  saved(): readonly SavedSelection[] {
    // oldest first by the time saved; a consumer gets its own copies, never the store's objects
    return [...this.runtime.saved.list].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map((c) => structuredClone(c));
  }

  /** Replace (or, with null, remove) a saved selection by its id — the identity a rename never moves. */
  private replaceSaved(id: string, next: SavedSelection | null): void {
    const store = this.runtime.saved;
    const at = store.list.findIndex((c) => c.id === id);
    if (next === null) store.list.splice(at, 1);
    else store.list[at] = next;
  }

  async savedRows(savedId: string): Promise<SavedRowsResult> {
    return readSavedRows(savedId, { ...this.rowsReads(), saved: (id) => this.runtime.saved.list.find((c) => c.id === id) });
  }

  async rowsAt(commitId: string): Promise<MomentRowsResult> {
    return readMomentRows(commitId, {
      ...this.rowsReads(),
      selectionsAt: (id) => (this.recordAt(id) === undefined ? undefined : this.selectionsAtTip(id)),
      // the one rule for reading a position again (`./positionRows.ts`), asked at the CITED commit, never the cursor's;
      // a table no source answers has no version to compare, so it reads as it stands (`PositionJudgement · rowsHere`)
      standingAt: (id, table) => (this.runtime.sources[table] === undefined ? {} : positionRowsAt(this.recordAt(id)!, table, this.position.tableDataOf(table))),
    });
  }

  /** What the one rows read asks of this session (`./savedRows.ts` · `RowsReads`), at the cursor. */
  private rowsReads(): RowsReads {
    const table = this.defaultTable;
    return {
      table,
      holdsView: (viewId) => this.holdsView(viewId),
      tableFor: (viewId) => this.tableFor(viewId),
      columns: () => this.effectiveColumnsOf(table),
      tablesHere: () => this.tablesAt(),
      relations: () => this.relationsAt(),
      places: () => this.rowPlaces(),
      window: (query, also, stood) => this.windowOf(query, also, stood),
    };
  }

  /**
   * Every address that DRAWS rows, with its table and the name a person knows
   * it by: each view that is not a picture (a picture draws none) and not a
   * frame (a frame draws through its layers), then each layer.
   */
  private rowPlaces(): readonly SavedRowsPlace[] {
    const out: SavedRowsPlace[] = [];
    for (const address of addressesOf(this.runtime.views.values())) {
      if (this.placeOf(address)!.view.picture !== undefined || this.frameOf(address) !== undefined) continue;
      const label = labelAt(this.runtime.views, address);
      out.push({ address, table: this.tableFor(address), ...(label !== undefined ? { label } : {}) });
    }
    return out;
  }

  restoreSaved(list: readonly RestorableSaved[]): RestoreResult {
    return restoreSavedInto(this.runtime.saved, list, new Set(this.runtime.views.keys()), this.runtime.commitIds);
  }

  saveSelection(name: string, source: SaveSelectionSource, as: Actor = 'user'): SaveSelectionResult {
    const trimmed = name.trim();
    if (trimmed.length === 0) return { ok: false, rejected: 'a saved selection needs a name' };
    if (this.saved().some((c) => c.name === trimmed)) return { ok: false, rejected: `"${trimmed}" is already saved — rename or forget it first` };
    const gathered = this.gatherConditions(source);
    if ('rejected' in gathered) return { ok: false, rejected: gathered.rejected };
    const on = { table: this.defaultTable, version: this.sourceVersion(this.defaultTable) };
    const saved: SavedSelection = { id: mintRecordId(PICTURE_ID_PREFIX, this.runtime.saved), name: trimmed, conditions: gathered.conditions, by: as, at: new Date().toISOString(), on, ...(gathered.from.length > 0 ? { from: gathered.from } : {}) };
    this.runtime.saved.list.push(saved);
    return { ok: true, saved };
  }

  /** The conditions a source names, judged: every live clause, one view's live clause, or explicit ones (each with a declared view, a field or pair, and a value). */
  private gatherConditions(source: SaveSelectionSource): { readonly conditions: readonly SavedClause[]; readonly from: readonly string[] } | { readonly rejected: string } {
    if ('live' in source) {
      if (this.activeFilters.size === 0) return { rejected: 'nothing is selected to save' };
      const conditions: SavedClause[] = [];
      const from: string[] = [];
      for (const [viewId, clause] of this.activeFilters) {
        conditions.push(clauseOfLive(viewId, clause, this.liveQuestionOf(viewId)));
        const commit = this.activeFilterCommits.get(viewId);
        /* v8 ignore next -- every live clause was landed by a door that records its commit beside it; the arm keeps the type honest */
        if (commit !== undefined) from.push(commit);
      }
      return { conditions, from };
    }
    if ('viewId' in source) {
      if (!this.holdsView(source.viewId)) return { rejected: `no declared view "${source.viewId}" — the views are ${[...this.runtime.views.keys()].join(', ')}` };
      const live = this.activeFilters.get(source.viewId);
      if (live === undefined) return { rejected: `"${source.viewId}" has nothing selected to save` };
      const commit = this.activeFilterCommits.get(source.viewId);
      /* v8 ignore next -- every live clause was landed by a door that records its commit beside it; the arm keeps the type honest */
      return { conditions: [clauseOfLive(source.viewId, live, this.liveQuestionOf(source.viewId))], from: commit !== undefined ? [commit] : [] };
    }
    if (!Array.isArray(source.conditions) || source.conditions.length === 0) return { rejected: 'a saved selection needs at least one condition' };
    const conditions: SavedClause[] = [];
    const seen = new Set<string>();
    for (const c of source.conditions) {
      if (!this.holdsView(c.viewId)) return { rejected: `no declared view "${c.viewId}" — the views are ${[...this.runtime.views.keys()].join(', ')}` };
      if (seen.has(c.viewId)) return { rejected: `the picture already has a condition on "${c.viewId}" — one condition per view` };
      seen.add(c.viewId);
      if (isPairKind(c.kind)) {
        if (c.fields === undefined) return { rejected: `a ${c.kind} condition on "${c.viewId}" needs its two fields` };
      } else if (typeof c.field !== 'string' || c.field.length === 0) {
        return { rejected: `a ${c.kind} condition on "${c.viewId}" needs a field` };
      }
      // a picture is what was SELECTED, so a condition carries a value — and `null` is the one spelling of
      // CLEARED (README, beside law 6), which is the opposite of a picture rather than a value in one
      if (c.value === undefined || c.value === null) return { rejected: `the condition on "${c.viewId}" needs a value — an interval its bounds, a match its values, a point its value; null is a CLEAR, and a picture is what was selected` };
      conditions.push({
        viewId: c.viewId,
        kind: c.kind,
        // the PAIR kinds carry their columns in `fields` and only a display label in `field` —
        // dropping the pair here would leave `applySaved`'s column gate reading the label as a column
        field: c.kind === 'cell' ? cellFieldLabel(c.fields!) : c.kind === 'neighbourhood' ? neighbourhoodFieldLabel(c.fields!) : c.field,
        ...(isPairKind(c.kind) ? { fields: [c.fields![0], c.fields![1]] as const } : {}),
        value: copyValue(c.value),
      });
    }
    return { conditions, from: [] };
  }

  renameSaved(from: string, to: string, as: Actor = 'user'): SaveSelectionResult {
    const next = to.trim();
    if (next.length === 0) return { ok: false, rejected: 'a saved selection needs a name' };
    const current = this.saved().find((c) => c.name === from);
    if (current === undefined) return { ok: false, rejected: `no saved selection "${from}" — the saved ones are ${this.savedNames()}` };
    if (next === from) return { ok: true, saved: current }; // the name it already has: nothing changed, so no edit is recorded
    if (this.saved().some((c) => c.name === next)) return { ok: false, rejected: `"${next}" is already saved — rename or forget it first` };
    // renaming is free: a note links the picture's id, so no link can break — only the words it shows may go stale
    const renamed: SavedSelection = { ...current, name: next, editedBy: as, editedAt: new Date().toISOString() };
    this.replaceSaved(current.id, renamed);
    return { ok: true, saved: renamed };
  }

  forgetSaved(name: string): SaveSelectionResult {
    const current = this.saved().find((c) => c.name === name);
    if (current === undefined) return { ok: false, rejected: `no saved selection "${name}" — the saved ones are ${this.savedNames()}` };
    // forgetting really would break a link: the words point at this id and nothing would answer
    const linked = this.notesLinking(current.id);
    if (linked.length > 0) return { ok: false, rejected: `"${name}" is linked from ${linked.join(', ')} — change the link in the words first` };
    this.replaceSaved(current.id, null);
    return { ok: true, saved: current };
  }

  async applySaved(name: string, cause: Cause, opts: ApplySavedOptions = {}): Promise<ApplySavedResult> {
    const saved = this.saved().find((c) => c.name === name);
    if (saved === undefined) return { ok: false, rejected: `no saved selection "${name}" — the saved ones are ${this.savedNames()}` };
    // the judge below reads the engine at THIS position, and every act the apply lands is bound to it: each lands
    // only where the apply's own last act left the session (`heldGuard`; each dispatch then judges its own commit)
    let standsAt = this._cursor;
    // JUDGE FIRST, CLEAR SECOND: a condition on a view no longer here, or on a field the table no longer has, is refused before anything is touched — an apply that could land nothing clears nothing
    // the columns of each table a condition is gated on (a layer's own; the default for a view), asked once per table
    const hasByTable = new Map<string, ReadonlySet<string>>();
    const refused: { viewId: string; rejected: string }[] = [];
    const landable: SavedClause[] = [];
    for (const c of saved.conditions) {
      if (!this.holdsView(c.viewId)) {
        refused.push({ viewId: c.viewId, rejected: `"${c.viewId}" is no longer on the dashboard` });
        continue;
      }
      const table = this.tableFor(c.viewId);
      let has = hasByTable.get(table);
      if (has === undefined) {
        const cols = await this.effectiveColumnsOf(table);
        if ('rejected' in cols) {
          // WHY not always the whole-apply abort below: a table an ACT mints and has not landed at
          // THIS cursor is not a broken engine (the case the abort exists for, `saved.test.ts`, "an
          // engine that cannot list columns…") — it is honestly refused, per cursor, in the probe
          // door's own voice (`tableNotHere`), and the OTHER conditions still get their chance.
          const notHere = this.tableNotHere(c.viewId);
          if (notHere !== null) {
            refused.push({ viewId: c.viewId, rejected: notHere.detail });
            continue;
          }
          return { ok: false, rejected: `"${name}" cannot be applied here — ${cols.rejected}` }; // the select door would refuse every condition without the columns: say so before clearing anything
        }
        has = new Set(cols.map((col) => col.name));
        hasByTable.set(table, has);
      }
      // a two-column condition is gated on BOTH its columns; a one-column condition on its own (`field` is a joint LABEL for the pair kinds, never a column)
      const missing = (c.fields !== undefined ? [...c.fields] : [c.field]).find((f) => !has!.has(f));
      if (missing !== undefined) {
        refused.push({ viewId: c.viewId, rejected: `table "${table}" no longer has the column "${missing}"` });
        continue;
      }
      const cannot = this.probeGuard(c.viewId, c.kind);
      if (cannot !== null) {
        refused.push({ viewId: c.viewId, rejected: cannot.detail });
        continue;
      }
      // a WALK is re-ASKED, so the question it recorded is judged here too (R5) — for the
      // reason a missing column is: a picture whose walk this build cannot run must be
      // refused BEFORE anything lands, or the reader gets half a picture and no sentence.
      const unaskable = c.kind === 'neighbourhood' ? walkRefusal({ ...walkAsked(c.value as NeighbourhoodValueBody).walk, seed: null }) : null;
      if (unaskable !== null) {
        refused.push({ viewId: c.viewId, rejected: unaskable });
        continue;
      }
      landable.push(c);
    }
    if (landable.length === 0) return { ok: false, rejected: `"${name}" cannot be applied here — ${refused.map((r) => r.rejected).join('; ')}` };
    const correlationId = `saved:${name}#${this.log.records.length}`; // one id for the whole batch: the rail folds it (undo is per commit today)
    const intent = cause.intent !== undefined ? `${cause.intent} — applied saved selection ${name}` : `applied saved selection ${name}`; // the name always rides the cause
    const stamped: Cause = { ...cause, intent };
    const dispatchOpts = opts.as !== undefined ? { as: opts.as } : {};
    const applied: CommitRecord[] = [];
    const cleared: CommitRecord[] = [];
    // replace: the picture comes back — every live filter on a view the picture does not name is cleared first, kind-faithfully, and marked as making room (no link remembers it)
    const named = new Set(saved.conditions.map((c) => c.viewId));
    const clears = (opts.mode ?? 'replace') === 'replace' ? [...this.activeFilters].filter(([viewId]) => !named.has(viewId)) : [];
    /** How many of the clears, and of the landable conditions, were sent. */
    let clearsSent = 0;
    let sent = 0;
    /** What this apply landed, in words: a caller who runs it again knows what is already there. */
    const landedWords = (): string => [...cleared.map((r) => `the clear of "${r.viewId}"`), ...applied.map((r) => `the condition on "${r.viewId}"`)].join(', ');
    /** The history moved under the apply: nothing more is sent. Nothing landed yet → refused whole; else what was not sent is refused in the same words. */
    const movedUnder = (): ApplySavedResult | undefined => {
      const landed = applied.length + cleared.length > 0;
      const moved = this.movedFrom(standsAt, landed ? `${landedWords()} stayed landed and the rest of the saved selection was not applied` : undefined);
      if (moved === undefined) return undefined;
      if (!landed) return { ok: false, rejected: moved };
      const unsent = [...clears.slice(clearsSent).map(([viewId]) => viewId), ...landable.slice(sent).map((c) => c.viewId)];
      return { ok: true, name, correlationId, applied, cleared, refused: [...refused, ...unsent.map((viewId) => ({ viewId, rejected: moved }))] };
    };
    const making: Cause = { ...stamped, replacedBy: name };
    for (const [viewId, clause] of clears) {
      const moved = movedUnder();
      if (moved !== undefined) return moved;
      clearsSent += 1;
      const r = await this.dispatch({ ...clearAction(viewId, clause, making), ...this.offerFor(), correlationId }, dispatchOpts);
      // a clear of a live clause on a declared view is refused only when the history moved while it read
      if (!r.ok) {
        refused.push({ viewId, rejected: r.rejection.detail });
        continue;
      }
      /* v8 ignore next -- a landed clear always carries its commit; the arm keeps the type honest */
      if (r.commit !== undefined) { cleared.push(r.commit); standsAt = r.commit.id; }
    }
    for (const c of landable) {
      const moved = movedUnder();
      if (moved !== undefined) return moved;
      sent += 1;
      const r = await this.dispatch({ ...selectionAction(c, stamped), ...this.offerFor(), correlationId }, dispatchOpts);
      // the pre-flight judges every refusal the doors know (view, columns, capability, an unaskable walk); what is
      // left is the history moving while this act read the engine, which the act refuses in its own words
      if (!r.ok) {
        refused.push({ viewId: c.viewId, rejected: r.rejection.detail });
        continue;
      }
      /* v8 ignore next -- a landed select/filter always carries its commit; the arm keeps the type honest */
      if (r.commit !== undefined) { applied.push(r.commit); standsAt = r.commit.id; }
    }
    // an apply that landed nothing did not happen: it is refused, never answered `ok`
    if (applied.length + cleared.length === 0) {
      /* v8 ignore next -- the pre-flight judged every other refusal, so an apply that landed nothing was moved under */
      return { ok: false, rejected: this.movedFrom(standsAt) ?? `"${name}" cannot be applied here — ${refused.map((r) => r.rejected).join('; ')}` };
    }
    return { ok: true, name, correlationId, applied, cleared, refused };
  }

  /**
   * The offer a replayed act answers when this session requires one, or nothing
   * when it does not. Recomputed per call, never once per batch: every landed
   * commit moves the cursor, and the stamp with it. WHY a replay answers the
   * offer itself: the person chose the picture; the offer is only the
   * position's stamp, not a second choice — `executePlan` keeps the same law.
   */
  private offerFor(): { readonly asOf?: string } {
    return this.requireOffer ? { asOf: this.offerStamp() } : {};
  }

  /** The notes on screen whose words link a saved selection by its id — forgetting it would break their links. */
  private notesLinking(id: string): string[] {
    return this.wordsLinking('saved', id);
  }

  /** The words on screen (notes, the dashboard's, a view's) whose refs link a record by `field` and id — forgetting it would break their links. */
  private wordsLinking(field: 'saved' | 'bookmark', id: string): string[] {
    const out: string[] = [];
    for (const [subject, slots] of this.activeProse) {
      for (const record of slots.values()) {
        if (record.refs?.some((r) => r[field] === id)) {
          out.push(subject.startsWith(NOTE_PROSE_PREFIX) ? `note ${subject.slice(NOTE_PROSE_PREFIX.length)}` : subject);
          break;
        }
      }
    }
    return out;
  }

  /** The saved names, for a refusal sentence — or "none" when nothing is saved. */
  private savedNames(): string {
    const names = this.saved().map((c) => `"${c.name}"`);
    return names.length === 0 ? 'none' : names.join(', ');
  }

  /**
   * The saved selections an OLDER log recorded as annotations on selection
   * commits (the note's `field` names the commit, its `value` the name) —
   * read as one-condition pictures so nothing already recorded is lost.
   * Newest wins per commit and per name.
   */

  /** How many rows the live selection keeps — the engine counts; no row is materialised. */
  private async selectedCount(table: string, clauses: readonly PredicateClause[], extent?: number, at?: string): Promise<number | null> {
    const provider = this.providerOf(table, at);
    if (!provider) return null;
    const res = await this.ask(table, provider, clauses, { mode: 'count', ...(extent !== undefined ? { extent } : {}) }, at);
    return isRejection(res) ? null : res.count;
  }

  /**
   * Resolve a declared analysis's input rows, surfacing a backend rejection
   * (R14) — and DETACHING them, which is the part that matters.
   *
   * This is the one place rows leave the engine for an analysis, so it is the
   * one place the detach law (`../detach/README.md`) has to be kept: **a reader
   * never holds the object the system is still using.** An analysis is a
   * reader, and the object it is handed does not stay in its hands — it goes to
   * footprintjs as a run input, and footprintjs COMMITS what it is given, which
   * freezes it. Handing over the provider's own row objects therefore froze the
   * table, and the next analysis to materialize a column into a row-layout
   * store found the rows unextensible:
   *
   *     analysis "f" ran, but writing column "twice" back into table "data"
   *     threw: Cannot add property twice@s2, object is not extensible
   *
   * The copy is here rather than in any one analysis, because a fix inside
   * `groupByAnalysis` would make that analysis safe and leave the door open for
   * the next one somebody writes. Every analysis is safe by construction now —
   * including one that does not exist yet — and none of them has to know.
   *
   * One row object per row, shallow: the failure was a write to the row itself,
   * and the CELLS are borrowed values the analyses only read (the reads-are-
   * borrowed-references rule, unchanged).
   */
  private async resolveAnalysisInput(
    producesColumns: boolean,
    table: string,
    reads: readonly string[] = [],
    requireComplete = false,
  ): Promise<AnalysisRunInput | ReadRefusal> {
    // Columns-channel analyses run over the FULL table (materialized values must
    // align to the row order); every other channel runs over the selection — one query either way.
    // The selection is the clauses that REACH this table (`clausesOn`), the rule every other own-table
    // read keeps: a layer's clause on another table names columns this table has not, and a provider
    // handed one refuses the read — reported as a degenerate fit, a claim about the data.
    const rows = await this.allRows(table, producesColumns ? [] : await this.clausesOn(table), requireComplete);
    if ('rejected' in rows) return rows;
    const beside = await this.resolveRelatedRows(reads);
    if ('rejected' in beside) return beside;
    return { rows: rows.map(copyRow), related: beside.related };
  }

  /**
   * The rows of the tables an analysis declared it READS beside its own — one
   * query each, at the cursor, under that table's own clauses.
   *
   * The permission was granted at the door; this is the reading, and it holds
   * the own table's rules where they are the same rules: the query goes through
   * `ask`, so a derived column an earlier act landed is visible and wears its
   * logical name, and the rows are DETACHED, because they go to footprintjs as
   * a run input and footprintjs freezes what it is given. The clauses are the
   * one thing that cannot be borrowed: a related table is read under the
   * clauses that reach THAT table (`clausesOn`), never another table's — the
   * own table's "whole table for a columns analysis" rule is about the rows
   * being WRITTEN back, and nothing is written back here.
   *
   * A backend that refuses one stops the whole act — the analysis asked for
   * those rows, and half an input is not an input (R14).
   */
  private async resolveRelatedRows(reads: readonly string[]): Promise<{ related: RelatedRows } | ReadRefusal> {
    if (reads.length === 0) return { related: NO_RELATED_ROWS };
    const related: Record<string, readonly Row[]> = {};
    for (const table of reads) {
      const rows = await this.allRows(table, await this.clausesOn(table));
      // the refusal is carried WHOLE and only its sentence widened — the engine's own
      // rejection is what tells UNAVAILABLE from a judge's answer, and it is not this
      // door's to drop just because it is quoting the read one table along
      if ('rejected' in rows) return { ...rows, rejected: `related table "${table}": ${rows.rejected}` };
      related[table] = rows.map(copyRow);
    }
    return { related };
  }

  // ── capability resolution (R14 / R3) ─────────────────────────────────────────
  private probeCapability(
    viewId: string,
  ): { canProbe: boolean; encodings?: readonly EmissionKind[]; silentBecause?: string } | undefined {
    const adapter = this.adapters.get(viewId);
    if (adapter) return adapter.capabilities;
    const view = this.placeOf(viewId)?.view; // a layer answers with its view's capability — the frame's voice is the layers' voice
    if (view?.capability) {
      return {
        canProbe: view.capability.canProbe,
        ...(view.capability.encodings ? { encodings: view.capability.encodings } : {}),
        // the def's OWN words for being outside the grammar, carried un-reworded
        ...(view.capability.silentBecause !== undefined ? { silentBecause: view.capability.silentBecause } : {}),
      };
    }
    return undefined;
  }

  /**
   * WHY NO CLAUSE CAN BE ABOUT THIS VIEW, or nothing when one can.
   *
   * ONE owner of the derivation, so a host never makes it: a declared
   * `canProbe: false` IS an empty voice (`voiceOf` returns no kinds for it), so
   * the two facts a host used to read — no probe, no selection kinds — are one
   * fact, and this is where it is named. The words are the declaration's,
   * echoed only when it wrote any.
   */
  private silenceOf(cap: { canProbe: boolean; silentBecause?: string } | undefined, picture = false): ViewSilence | undefined {
    // a PICTURE view draws a declared resource, not rows (`../def/pictures.ts`): silent by what it is, whatever it declared
    if (picture) return { reason: 'picture', ...(cap?.silentBecause !== undefined ? { words: cap.silentBecause } : {}) };
    if (cap === undefined || cap.canProbe) return undefined;
    return { reason: 'declared', ...(cap.silentBecause !== undefined ? { words: cap.silentBecause } : {}) };
  }

  /**
   * Why a view cannot accept this probe HERE — the CODE it is refused under
   * and the sentence — or null when it can.
   *
   * Two refusals, deliberately two codes: what the view DECLARES is
   * `guard-failed` (a definition to re-read), and whether the table it draws
   * is here yet is `needs-act` (an act to perform). One door, so the three
   * probe paths cannot come to different conclusions.
   *
   * THE FRAME IS ITS LAYERS, judged FIRST: a gesture landed at an address that
   * reads no rows itself (`LinkView.frame` — a layered view with no view-level
   * `initial`; the MAP says so, `../def/layers.ts` · `readsOwnTable`, and
   * nothing is re-derived here) is refused in words naming the layers that
   * read for it. WHY refuse and not silently land: the address would hold a
   * clause no edge can carry (the default rule mints none into or out of a
   * frame) and no fold reads — a gesture the desk shows and nothing hears.
   * WHY `guard-failed` and not a new code: what refuses it is what the view
   * DECLARES (layers, and nothing bound at its own level) — a definition to
   * re-read, which is exactly this code's meaning; nothing about the cursor
   * or an act changes the answer. WHY before the capability: the frame's
   * voice is its layers' voice, so what it emits is moot at its own address,
   * and the layer list is the one repair that is true whatever kind was asked.
   */
  private probeGuard(viewId: string, kind: EmissionKind): { readonly code: GapCode; readonly detail: string } | null {
    const refuse = (detail: string): { readonly code: GapCode; readonly detail: string } => ({ code: 'guard-failed', detail });
    const frame = this.frameOf(viewId);
    if (frame !== undefined) return refuse(`view "${viewId}" reads only through its layers — a gesture lands under one of them: ${frame.join(', ')}`);
    // A PICTURE has no rows, so no selection of any kind can be made on it — judged before any capability,
    // because no declaration (nor a mounted adapter's) can give it rows (`../def/pictures.ts`, the one owner of the words)
    if (this.placeOf(viewId)?.view?.picture !== undefined) return refuse(pictureSelectionRefusal(viewId));
    const cap = this.probeCapability(viewId);
    if (!cap) {
      // No capability declared → the ASSUMED voice, read from the one helper
      // that answers "what can this view emit" everywhere else (`voiceOf`), so
      // the act door and the offers can never say different things. Every kind
      // but the walk is assumed, exactly as before; a walk is declared, because
      // nothing about an undeclared view says it has an edge to walk.
      if (!voiceOf(undefined).includes(kind)) return refuse(`view "${viewId}" declares no capability, and a ${kind} selection is never assumed — declare encodings: ["${kind}"] on it`);
    } else if (!cap.canProbe) {
      return refuse(`view "${viewId}" declares no-probe capability`);
    } else if (cap.encodings !== undefined && !impliedKinds(cap.encodings).includes(kind)) {
      return refuse(`view "${viewId}" does not encode a ${kind} selection`);
    }
    return this.tableNotHere(viewId);
  }

  /**
   * A view may draw a table an ACT mints (an aggregate's landed table — the
   * def door reads that off the declaration, `../def/builtinAnalyses.ts` ·
   * `mintedTables`). Such a table exists where its act landed, so whether the
   * view can be probed is a question about THIS CURSOR, not about the
   * definition: refused before the act, landing after it, refused again after
   * a seek back past it.
   *
   * It names the act, because the act is the repair. This is the honest
   * replacement for a definition declaring such a view `canProbe: false` — a
   * chart a reader can see and can never click, with no sentence saying why.
   * The voice is `viewQuery`'s `unknown-table`: the read door's twin refusal.
   */
  private tableNotHere(viewId: string): { readonly code: GapCode; readonly detail: string } | null {
    const table = this.tableFor(viewId);
    // WHY the act is asked FIRST: a DECLARED table is in `runtime.tables` and so is at every cursor, which
    // leaves today's law (the column check each probe path makes next, in its own sentences) untouched for
    // every ordinary view — and leaves no branch here that nothing can reach.
    const act = this.mintingActOf(table);
    if (act === undefined || this.tablesAt().includes(table)) return null;
    return { code: 'needs-act', detail: `view "${viewId}" draws "${table}", which the act "${act}" mints — it has not landed on this path` };
  }

  /**
   * Which declared act lands this table name, if any.
   *
   * WHY it reads `mintedTables` — the ONE owner (`../def/builtinAnalyses.ts`) —
   * off the def, and not a registry scan of its own: any table a LAYER can name
   * was already accepted by this SAME reader at build (`../def/layers.ts`, law
   * 2), so a second, independently-derived answer over `this.runtime.analyses`
   * could only ever repeat what this map already says, or silently drift from
   * it — two owners for one question. (An analysis registered after build via
   * `registerAnalysis` cannot back a LAYER either way: a layer's table is fixed
   * from the def at build, and any table it names was already required to be
   * declared or minted THEN.)
   */
  private mintingActOf(table: string): string | undefined {
    return mintedTables(this.runtime.def).get(table)?.analysisId;
  }

  // ── link (layer 4) — edit ONE edge of the graph, as a commit ───────────────────
  #doLink(action: Extract<DispatchAction, { verb: 'link' }>, as: Actor | undefined, intent: DispatchResult['intent'], agentCall?: AgentCallIdentity, approved?: Approved): DispatchResult {
    return this.withPublication('link', (publication) => {
      const { source, kind, target, response, mapping, channels, onClear, fold, cause, correlationId } = action;
      const id = edgeId(source, kind, target);
      // the same refusals a declared edge gets, in the same sentences (the response may be null = un-declare)
      const problems: string[] = [];
      const probe: LinkDecl = { source, kind, target, response: response ?? 'none', ...(mapping !== undefined ? { mapping } : {}), ...(channels !== undefined ? { channels } : {}), ...(onClear !== undefined ? { onClear } : {}), ...(fold !== undefined ? { fold } : {}) };
      // review finding: this call used to omit `reach`, so a runtime `link` dispatch
      // never got the reach-law refusal the SAME edge gets from the def door
      // (`validateDashboardDef`) — the "same sentences" the comment above promises
      // required it. Read off `this.runtime.def` (the ONE reader both doors share,
      // `../def/tableReach.ts`), not a second derivation.
      validateLinks([probe], undefined, this.runtime.links.views, problems, tableReachOf(this.runtime.def));
      if (problems.length > 0) {
        return this.reject('link', intent, this.gapLedger.file('guard-failed', 'link', problems.map((p) => p.replace(/^links\[0\]/, `link ${id}`)).join('; '), id), as);
      }
      const value: LinkDecl | null = response === null ? null : probe;
      const stamped = stampCause(cause, 'link', as);
      const { record } = publication.commit({
        ...(agentCall !== undefined ? { agentCall } : {}),
        ...approvalOf(approved),
        id: this.nextId(),
        parent: this._cursor,
        ...(correlationId !== undefined ? { correlationId } : {}),
        viewId: linkViewId(id),
        actorMeta: this.metaFor(source),
        kind: 'point',
        field: 'response',
        value,
        cause: stamped,
      });
      try { this.landed(record); }
      finally { rememberLinkLanding(this, record, value); }
      if (value === null) {
        this.activeLinks.delete(id);
        this.activeLinkCommits.delete(id); // R4
      } else {
        this.activeLinks.set(id, value);
        this.activeLinkCommits.set(id, record.id);
      }
      const linked = applyLinkOverrides(this.runtime.links, this.activeLinks).edges.find((e) => e.id === id);
      return { ok: true, verb: 'link', intent, commit: record, ...(linked !== undefined ? { linked } : {}) };
    });
  }

  // ── mountView (R3) ───────────────────────────────────────────────────────────
  mountView(viewId: string, adapter: ViewAdapter): { ok: true } | { ok: false; gap: RefusalGap } {
    if (!this.holdsView(viewId)) {
      return { ok: false, gap: this.missingView('mountView', viewId) };
    }
    this.adapters.set(viewId, adapter);
    return { ok: true };
  }

  // ── dispatch (R4) ─────────────────────────────────────────────────────────────
  async dispatch(action: DispatchAction, opts: DispatchOptions = {}): Promise<DispatchResult> {
    const verb = action.verb;
    const intent = this.runtime.intentOf(verb);
    const as = opts.as;
    const identity = parseAgentCall(opts.agentCall, { optional: true });
    if (!identity.ok) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, identity.detail), as);
    const agentCall = identity.identity;
    // who approved the act, as the host states it BESIDE the act (`./approvedAct.ts`): read once, as plain data
    const stated = readApproved(opts.approval);
    if (!stated.ok) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, stated.detail), as);
    const approved = stated.approved;
    // an approval is recorded on the commit its act lands: an act that lands none has no place for one, and says so
    const free = approved === undefined ? undefined : commitFree(action);
    if (free !== undefined) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, NO_COMMIT_TO_APPROVE(free), actTarget(action)), as);
    // an approval that names the position its approver was shown lands only there: judged here, at the door, and
    // again just before the commit is written (the act's own `asOf`, when it names one, is judged as it always was)
    const shown = approved?.asOf;
    const elsewhere = this.positionGuard(verb, actTarget(action), shown, intent, as);
    if (elsewhere !== null) return elsewhere;
    // in a session that requires an offer, that position stands as the offer of an act that names none; in any
    // other session an act that names no offer is judged as one always was
    const offered = this.requireOffer ? shown : undefined;
    // the CLEAR form of `select` (`./clearAll.ts`): several selections clear as one act and one commit; one is the
    // ordinary clear of that one, stored as a single clear always was, and judged below as every select is
    if ('clear' in action) {
      const cleared = this.clearAllFrom(action, intent, as, agentCall, action.asOf ?? shown, approved);
      if (!('cause' in cleared)) return cleared;
      action = cleared;
    }
    switch (action.verb) {
      case 'select': {
        const stale = this.offerGuard('select', action.viewId, kindOfAct(action), action.asOf ?? offered, intent, as);
        if (stale !== null) return stale;
        // D30: the cell form of `select` (fields+values) is the compound-cell
        // gesture — one gesture, ONE commit; the plain form stays the point probe.
        // packet 5: the NEIGHBOURHOOD form — one gesture on a node selects that
        // node AND what it touches. Read FIRST: `seed` is the one key no other
        // select form carries, and a walk names a field the way a point does.
        if ('seed' in action) {
          // the point form's law, and for the same reason: a walk must name the node it starts from, or say `null`
          if (action.seed === undefined) {
            return this.reject('select', intent, this.gapLedger.file('guard-failed', 'select', 'select.seed is missing — a neighbourhood names the node it walks from, or `null` to clear it (the one spelling of cleared; `undefined` does not survive JSON)', action.field), as);
          }
          return this.doNeighbourhoodProbe(action.viewId, action.field, action.seed, action.walk, action.cause, as, intent, action.correlationId, agentCall, action.asOf ?? shown, approved);
        }
        if ('fields' in action) {
          return this.doCellProbe(action.viewId, action.fields, action.values, action.cause, as, intent, action.correlationId, agentCall, action.asOf ?? shown, approved);
        }
        if ('values' in action) {
          // SET-1: the MATCH form — many values on one field, optional exclude; `values: null` clears.
          // ONE shape guard at the boundary (the doors need not each re-check): a typed gap, never a raw TypeError.
          if (action.values !== null && !Array.isArray(action.values)) {
            return this.reject('select', intent, this.gapLedger.file('guard-failed', 'select', 'select.values must be an array of values, or null to clear the match', action.field), as);
          }
          const value: MatchValue = action.values === null ? null : { values: action.values, ...(action.exclude === true ? { exclude: true } : {}) };
          return this.#doProbe(action.viewId, action.field, value, 'match', action.cause, as, intent, action.correlationId, agentCall, undefined, action.asOf ?? shown, approved);
        }
        // The POINT form. Cleared is `null` — the one spelling every kind uses,
        // because it is the only one that survives JSON (README, law 6). Every
        // other kind says so IN ITS TYPE (`range`, `values` are `… | null`); a
        // point's slot is `unknown`, so the door is where it gets said. A
        // missing value is refused rather than read as a clear: a point must
        // name what it selects, or say `null`.
        if (action.value === undefined) {
          return this.reject('select', intent, this.gapLedger.file('guard-failed', 'select', 'select.value is missing — a point names the value it selects, or `null` to clear it (the one spelling of cleared; `undefined` does not survive JSON)', action.field), as);
        }
        return this.#doProbe(action.viewId, action.field, action.value, 'point', action.cause, as, intent, action.correlationId, agentCall, undefined, action.asOf ?? shown, approved);
      }
      case 'filter': {
        const stale = this.offerGuard('filter', action.viewId, 'interval', action.asOf ?? offered, intent, as);
        if (stale !== null) return stale;
        // The point form's law, for the interval: `undefined` is the one value the selection port
        // (which mints it as CLEARED) and the fold (which keeps it as LIVE) disagree about, and a live
        // clause with no bounds breaks every read after it — so it reaches neither.
        // the caller's range is read ONCE, here; the door judges and records a plain copy of it (`#doProbe`)
        const range: unknown = action.range;
        if (range === undefined) {
          return this.reject('filter', intent, this.gapLedger.file('guard-failed', 'filter', 'filter.range is missing — an interval names its bounds, or `null` to clear it (the one spelling of cleared; `undefined` does not survive JSON)', action.field), as);
        }
        return this.#doProbe(
          action.viewId,
          action.field,
          range,
          'interval',
          action.cause,
          as,
          intent,
          action.correlationId,
          agentCall,
          takeNativeUndo(this, action),
          action.asOf ?? shown,
          approved,
        );
      }
      case 'annotate': {
        if ('finding' in action) {
          const target = action.target, cause = stampCause(action.cause, 'annotate', as), correlationId = action.correlationId;
          const refuse = (why: string) => this.reject('annotate', intent, this.gapLedger.file('guard-failed', 'annotate', why, target), as);
          const finding = readFinding(action.finding);
          if (!finding) return refuse('Name marks, a line or a band with a label of 1–80 characters, or remove an annotation by its id.');
          if (!this.holdsView(target)) return this.reject('annotate', intent, this.missingView('annotate', target), as);
          let label: string;
          if (finding.kind === 'remove') {
            const current = findingsByView(this.branchPath(this._cursor)).get(target)?.find(a => a.id === finding.id);
            if (!current) return refuse('This view holds no active annotation with that id.');
            label = current.label;
          } else {
            if (cause.requestedBy !== 'agent') return refuse('Only an agent can add an agent finding.');
            const readAt = this._cursor, table = this.tableFor(target), version = this.sourceVersion(table);
            const why = await checkFinding(finding, offset => this.windowOf({ viewId: target, offset, limit: 256 }, []));
            const moved = this.heldGuard('annotate', target, shown, readAt, intent, as);
            if (moved) return moved;
            if (version !== this.sourceVersion(table)) return refuse('The table changed while checking the finding. Ask again.');
            if (why) return refuse(why);
            label = finding.label;
          }
          return this.doAnnotate(target, label, cause, as, intent, correlationId, agentCall, approved, finding);
        }
        if (typeof action.note !== 'string') return this.reject('annotate', intent, this.gapLedger.file('guard-failed', 'annotate', 'An annotation note must be text.'), as);
        return this.doAnnotate(action.target, action.note, action.cause, as, intent, action.correlationId, agentCall, approved);
      }
      case 'link':
        return this.#doLink(action, as, intent, agentCall, approved);
      case 'describe':
        // three modes, told apart by the key each REQUIRES (`DispatchAction`): an accept with its key dropped is not a clear
        if ('accept' in action) return this.doAccept(action.viewId, action.slot, action.accept, action.cause, as, intent, action.correlationId, agentCall, approved);
        if ('decline' in action) return this.doDecline(action.viewId, action.slot, action.decline, action.cause, as, intent, action.correlationId, agentCall, approved);
        if (action.proposal === true) return this.doPropose(action.viewId, action.slot, action.record, action.cause, as, intent, action.correlationId, agentCall, approved);
        return this.doDescribe(action.viewId, action.slot, action.record, action.cause, as, intent, action.correlationId, agentCall, approved);
      case 'navigate': {
        // a navigate that names `asOf` lands only at that position. A layout note's door is synchronous (judged once
        // is judged at the commit); a window's door reads the engine first, so it judges again before its commit
        const moved = this.positionGuard('navigate', action.viewId, action.asOf, intent, as);
        if (moved !== null) return moved;
        if (action.window !== undefined && action.sort !== undefined) {
          return this.reject('navigate', intent, this.gapLedger.file('guard-failed', 'navigate', 'one navigate asks for a window or a sort, not both: send them as two acts', action.viewId), as);
        }
        if (action.window !== undefined) return this.doWindow(action.viewId, action.window, action.cause, as, intent, action.correlationId, agentCall, action.asOf ?? shown, approved);
        if (action.sort !== undefined) return this.doSort(action.viewId, action.sort, action.cause, as, intent, action.correlationId, agentCall, action.asOf ?? shown, approved);
        return this.doNavigate(action.viewId, action.field, action.value, action.cause, as, intent, action.correlationId, agentCall, approved);
      }
      case 'analyze':
        return this.doAnalyze(action, as, intent, agentCall, approved);
      case 'fork':
        return this.doFork(action.fromCommitId, intent, as);
      case 'bookmark':
        return this.doBookmark(action.label, action.cause, as, intent);
      case 'reencode':
        return 'bindings' in action
          ? this.doReencodeSet(action.viewId, action.bindings, action.cause, as, intent, action.correlationId, agentCall, approved)
          : this.doReencode(action.viewId, action.channel, action.field, action.cause, as, intent, action.correlationId, agentCall, approved);
    }
  }

  /**
   * The ONE refusal of an address no view or layer answers to (R14: needs-view), with the
   * closest addresses `whats_here` lists as data (`./nearestNames.ts`): the sentence stays as it
   * was, `nearest` is absent when nothing is close. The ledger files the row as it always did;
   * `nearest` rides only on the answer (`withNearest`), so `gaps()`, a checkpoint and the log
   * keep their bytes.
   */
  private missingView(op: GapOp, viewId: string, detail = `no declared view "${viewId}"`): RefusalGap {
    return withNearest(this.gapLedger.file('needs-view', op, detail, viewId), this.nearestViews(viewId));
  }

  /** The addresses `whats_here` lists (each view, then its layers) closest to `asked`, with their declared labels. */
  private nearestViews(asked: string): NearestView[] {
    const known = addressesOf(this.runtime.views.values()).map((address) => {
      const label = labelAt(this.runtime.views, address);
      return { name: address, ...(label !== undefined ? { label } : {}) };
    });
    return closestNames(asked, known).map(({ name, label }) => ({ viewId: name, ...(label !== undefined ? { label } : {}) }));
  }

  /** A `why` miss at an address no view answers to, with the closest addresses when any is close (the refusal's `nearest`). */
  private unknownViewMiss(target: Extract<WhyTarget, { viewId: string }>): WhyResult {
    const nearest = this.nearestViews(target.viewId);
    return { ok: false, missing: 'no-such-target', target, ...(nearest.length > 0 ? { nearest } : {}) };
  }

  /**
   * The ONE refusal of a column the table does not have here (R14: needs-column), with the
   * closest columns `whats_here` lists for that table (`columns[table]`, the same facets, labels
   * included) as data. `cols` is the branch-scoped reading the guard just judged against.
   */
  private missingColumn(op: GapOp, field: string, table: string, cols: readonly ResolvedColumn[]): RefusalGap {
    return withNearest(this.gapLedger.file('needs-column', op, `no column "${field}" in table "${table}"`, field), this.nearestColumns(field, table, cols));
  }

  /** The columns `whats_here` lists for a table (`columns[table]`, labels included) closest to `asked`. */
  private nearestColumns(asked: string, table: string, cols: readonly ResolvedColumn[]): NearestColumn[] {
    const known = this.runtime.encoding.facetsOf(table, cols).map((f) => ({ name: f.field, ...(f.label !== undefined ? { label: f.label } : {}) }));
    return closestNames(asked, known).map(({ name, label }) => ({ field: name, ...(label !== undefined ? { label } : {}) }));
  }

  private reject(verb: DispatchVerb, intent: DispatchResult['intent'], gap: RefusalGap, actor: Actor | undefined): DispatchResult {
    this.noteRefused(actor, gap);
    return { ok: false, verb, intent, rejection: gap };
  }

  /** The journal's record of something not done: the one writer of a `refused` side act, for a refusal and for a decline. */
  private noteRefused(actor: Actor | undefined, gap: GapRow, declined?: Pick<DeclinedAct, 'by' | 'reason' | 'what'>) {
    return side(this, actor, {
      kind: 'refused', op: gap.op, code: gap.code, target: gap.target,
      ...(declined === undefined ? {} : {
        declinedBy: declined.by,
        ...(declined.reason !== undefined ? { reason: declined.reason } : {}),
        // what was declined when it was not one act, in the words the gap's sentence says it in (`declinedCall`)
        ...(declined.what !== undefined ? { what: declined.what } : {}),
      }),
    });
  }

  /**
   * An act a host held, and someone declined (`./approvedAct.ts`): one gap under `declined` and its side act,
   * through the refusal path every refusal takes. No commit lands, and neither the cursor nor a fold moves.
   */
  [declineAct](declined: DeclinedAct): GapRow {
    const gap = this.gapLedger.file('declined', declined.op, declinedDetail(declined), declined.target);
    const row = this.noteRefused(declined.asked, gap, declined);
    // the call the act was asked in is kept beside the row, never on it, as a move's is (`./orderedHistory/moveCalls.ts`)
    if (row !== undefined && declined.agentCall !== undefined) rememberDeclinedCall(this, row.id, declined.agentCall);
    return gap;
  }

  async #doProbe(
    viewId: string,
    field: string,
    value: unknown,
    kind: 'point' | 'interval' | 'match',
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    undo?: UndoOperation,
    asOf?: string,
    approved?: Approved,
  ): Promise<DispatchResult> {
    return this.withPublication(kind === 'interval' ? 'filter' : 'select', async (publication) => {
      const verb: DispatchVerb = kind === 'interval' ? 'filter' : 'select';
      // 1. the view must be declared (R14: needs-view) — a layer address names a declared layer of one.
      if (!this.holdsView(viewId)) {
        return this.reject(verb, intent, this.missingView(verb, viewId), as);
      }
      // 2. the view's own door (R14): what it DECLARES (`guard-failed`) and whether the table it draws is
      //    here yet (`needs-act`) — one guard, and it says which code it is refused under.
      const guard = this.probeGuard(viewId, kind);
      if (guard) return this.reject(verb, intent, this.gapLedger.file(guard.code, verb, guard.detail, viewId), as);
      // 2b. a probe may not target a reserved session field (R6: keep the log's
      //     test-analog channel uncorruptible by an ordinary select/filter).
      if (RESERVED_PROBE_FIELDS.has(field)) {
        return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `field "${field}" is reserved by the session and cannot be selected on`, field), as);
      }
      // 2b'. A RANGE IS READ ONCE, AS DATA (`../data/rangeEnd.ts` · `copyRange`): every later step reads the
      //      plain COPY, and the copy is what the record keeps — a Proxy or a getter cannot be judged as one
      //      range and kept as another, and a getter that throws is a refusal, never a rejected dispatch. Its
      //      ends are judged by the one rule for two ends at 3d, once the column has had its say.
      if (kind === 'interval' && value !== null) {
        const copied = copyRange(value, RANGE_END_NAMES);
        if (!copied.ok) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `${verb} on "${field}": ${copied.issue}`, field), as);
        value = copied.range;
      }
      // 2c. what the clause compares the column with is ONE PLAIN VALUE each. Anything else — an array
      //     as a point's value above all — has no single literal: the recorded SQL used to carry its
      //     text unquoted, and the rows it kept were not the rows that SQL names.
      const unplain = notOnePlainValue(kind, value);
      if (unplain !== null) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `${verb} on "${field}": ${unplain}`, field), as);
      // 3. the field must be a column VISIBLE on this branch (R14: needs-column /
      //    needs-backend-data). A materialized column absent from the cursor's
      //    branch fold is honestly `needs-column` here — branch isolation.
      const table = this.tableFor(viewId); // a layer's own table; the default for a view
      const cols = await this.effectiveColumnsOf(table);
      if ('rejected' in cols) {
        return this.reject(verb, intent, this.gapLedger.file('needs-backend-data', verb, cols.rejected, field), as);
      }
      const column = cols.find((c) => c.name === field);
      if (column === undefined) {
        return this.reject(verb, intent, this.missingColumn(verb, field, table, cols), as);
      }
      // 3c. …AND THE VALUES MUST BE ABLE TO ADDRESS IT. A clause of the wrong quantity keeps no row, and
      //     until this step it LANDED: a drag across a band drawn over a column of numbers emitted a set
      //     of SPELLINGS, the door took it, the commit went on the record and every picture emptied — 4
      //     commits before the drag and 5 after, the refusal ledger unchanged, 185 marks in force and
      //     then 0. A landed clause that kept nothing is worse than a refusal AND worse than the dead
      //     gesture it replaced, because the record now claims the question was answered. So it is
      //     refused BY NAME, under a code an agent can branch on, with the column and what it was
      //     handed (`unaddressableClause` / `unaddressableValueRefusal`, `../encoding/frame.ts` — the
      //     value-level tier of law 13, whose own interval sentence this quotes verbatim). The scale is
      //     the column's own through `frameScaleOf`, never re-derived; a type nothing folds from, and a
      //     column folded as CATEGORIES (whose fold names every cell it meets, so a column reported as
      //     text may honestly hold numbers), are not judged at all — refused on evidence, never on
      //     ignorance. The chart tier lands the column's own values now (`slotValues`,
      //     `vizfootprint-ui/primitives`), so this fence is what the NEXT one meets.
      const scale = frameScaleOf(column.type);
      const unaddressable = unaddressableClause(kind, value, scale);
      if (unaddressable !== null) {
        // `scale` is defined here by construction: `unaddressableClause` answers null for an unfolded one
        return this.reject(verb, intent, this.gapLedger.file('unaddressable-value', verb, unaddressableValueRefusal(`view "${viewId}"`, field, kind, scale!, unaddressable.delivered), field), as);
      }
      // 3d. THE RULE FOR A NEW ACT'S TWO ENDS (`../data/rangeEnd.ts` · `newRangeIssue`): finite numbers or
      //     documented moments, one kind, the low end not above the high end — the rule the agent's admission
      //     asks too. A STORED range (a replay, a restore) is never asked this; it is read as it was written
      //     (`readStoredRange`). After 3c, so an end of the wrong kind for its column keeps that sentence.
      const unruly = kind === 'interval' && value !== null ? newRangeIssue(value, RANGE_END_NAMES) : null;
      if (unruly !== null) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `${verb} on "${field}": ${unruly}`, field), as);
      // 3b. the clause TRAVELS the relations its edges carry, BEFORE the commit is written (`travelFor`): an engine
      //     read, like step 3's, that cannot fail the act — a refusal is filed beside it. Nothing to travel for a clear.
      const landing = isClearedSelection({ kind, value }) ? null : await this.travelFor(viewId, probeClause(kind, field, value), verb);
      // 4. land the cause-tagged clause commit (commit-on-intent) + update the active filter set.
      //    Parent is the CURSOR: a probe from a past cursor branches (R8 branch-on-act). A named position is
      //    judged again here, with nothing awaited before the commit: the reads above may have let another act land.
      const moved = this.heldGuard(verb, viewId, asOf, publication.readAt, intent, as);
      if (moved !== null) return moved;
      const stamped = stampCause(cause, verb, as);
      const { record, clause } = publication.commit(bindPointAppend(this, cause, {
        ...(agentCall !== undefined ? { agentCall } : {}),
        ...approvalOf(approved),
        id: this.nextId(),
        parent: this._cursor,
        ...(correlationId !== undefined ? { correlationId } : {}),
        viewId,
        actorMeta: this.metaFor(viewId), // a layer lands as its own source under its address
        kind,
        field,
        value,
        cause: stamped,
      }), ({ record, clause }) => this.notifyAdapter(viewId, clause, verb, record.id));
      if (undo) this.#landRecord(record, undo);
      else this.landed(record);
      if (landing === null) {
        if (record.cause.revertOf === undefined && record.cause.replacedBy === undefined) this.noteCleared(viewId, record.id); // an undo takes the selection back, it does not "clear" it; nor does a clear that makes room for a saved picture
        this.activeFilters.delete(viewId);
        this.activeFilterCommits.delete(viewId); // a cleared selection is no longer an input dependency
      } else {
        this.clearedFilters.delete(viewId);
        // THE LIVE CLAUSE IS THE RECORD'S. The travel above judged the probe over the DISPATCHER's own
        // value (a match's `values` array, an interval's `range` pair), and the log has since copied
        // and deep-frozen it into `record.value`. Keeping the probe's clause would keep the caller's
        // array: a `push` after the act moved the live selection while the record stood still (pinned
        // in matchSelect.test.ts), and the memory engine's set, built once per array (`predicate.ts` ·
        // `membershipOf`), would then read one thing while `resolvePredicateSQL` re-read another. The
        // seek/fold path (`rebuildFold`'s live-clause ternary) builds from the record; so does this.
        this.activeFilters.set(viewId, probeClause(kind, field, record.value));
        this.activeFilterCommits.set(viewId, record.id); // a superseded select on the same view drops out here
        this.noteTravel(record.id, landing.travel); // what the clause became elsewhere, keyed like the commit that landed it
      }
      // R3 inbound: hand the resolved clause to a mounted adapter to re-render.
      // OUTBOUND — after the act, and unable to fail it (see notifyAdapter).

      return { ok: true, verb, intent, commit: record };
    });
  }

  /**
   * The CELL probe (D30): one heatmap-cell gesture selects on TWO fields at
   * once and lands ONE cause-tagged commit whose predicate is the AND of both
   * sides — the ruling is one gesture = one commit, never two
   * correlationId-linked ones. Rides the `select` verb (mandatory-analytical;
   * the vocabulary stays at 8 verbs) and the SAME fold key
   * (`selection:${viewId}`, last-wins per view), so branching / compare /
   * time-travel machinery is untouched by construction. `values: null`
   * clears the cell exactly like a cleared interval.
   */
  private async doCellProbe(
    viewId: string,
    fields: readonly [string, string],
    values: CellValues,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    asOf?: string,
    approved?: Approved,
  ): Promise<DispatchResult> {
    return this.withPublication('select', async (publication) => {
      const verb: DispatchVerb = 'select';
      // 1. the view must be declared (R14: needs-view) — a layer address names a declared layer of one.
      if (!this.holdsView(viewId)) {
        return this.reject(verb, intent, this.missingView(verb, viewId), as);
      }
      // 2. the view's own door (R14, the two codes of `probeGuard`) — a cell must be a
      //    DECLARED emission kind (the classic charts honestly do not emit cells).
      const guard = this.probeGuard(viewId, 'cell');
      if (guard) return this.reject(verb, intent, this.gapLedger.file(guard.code, verb, guard.detail, viewId), as);
      // 2b. a cell is a TWO-field gesture — the same field twice is almost
      //     certainly a caller bug, refused honestly rather than landing a
      //     double constraint that looks like a heatmap cell but is not one.
      if (fields[0] === fields[1]) {
        return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `a cell selects on two DIFFERENT fields — got "${fields[0]}" twice`, fields[0]), as);
      }
      // 2c. neither side may target a reserved session field (R6, both sides).
      for (const field of fields) {
        if (RESERVED_PROBE_FIELDS.has(field)) {
          return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `field "${field}" is reserved by the session and cannot be selected on`, field), as);
        }
      }
      // 2d. THE CELL IS READ ONCE, AS DATA (`../data/rangeEnd.ts` · `copyCellValues`, the filter door's
      //     `copyRange` for two sides): each side is one plain value or a [low, high] pair of ends, read once
      //     into a plain COPY — what every later step judges, and what the record keeps. A getter, a Proxy
      //     trap or a revoked Proxy is a refusal in words, never a rejected dispatch.
      if (values !== null) {
        const copied = copyCellValues(values, RANGE_END_NAMES);
        if (!copied.ok) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `select on "${cellFieldLabel(fields)}": ${copied.issue}`, fields[0]), as);
        const sides = copied.values as NonNullable<CellValues>;
        values = sides;
        // 2e. a range side meets the rule for a NEW act's two ends (`newRangeIssue`) here, in words
        for (const [at, side] of sides.entries()) {
          const unruly = Array.isArray(side) ? newRangeIssue(side, RANGE_END_NAMES) : null;
          if (unruly !== null) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `select on "${cellFieldLabel(fields)}": the ${at === 0 ? 'x' : 'y'} side: ${unruly}`, fields[at]!), as);
        }
      }
      // 3. BOTH fields must be columns VISIBLE on this branch (R14: needs-column
      //    / needs-backend-data) — the doProbe guard, applied to each side.
      const table = this.tableFor(viewId); // a layer's own table; the default for a view
      const cols = await this.effectiveColumnsOf(table);
      if ('rejected' in cols) {
        return this.reject(verb, intent, this.gapLedger.file('needs-backend-data', verb, cols.rejected, fields[0]), as);
      }
      for (const field of fields) {
        if (!cols.some((c) => c.name === field)) {
          return this.reject(verb, intent, this.missingColumn(verb, field, table, cols), as);
        }
      }
      // 3b. the cell TRAVELS the relations its edges carry, before the commit — the point door's step, the same law
      const landing = values === null ? null : await this.travelFor(viewId, { kind: 'cell', fields: [fields[0], fields[1]], value: values } satisfies CellClause, verb);
      // 4. land ONE cause-tagged compound commit (commit-on-intent). Parent is
      //    the CURSOR: a cell select from a past cursor branches (R8), like doProbe. A named position is judged
      //    again here, as doProbe judges it.
      const moved = this.heldGuard(verb, viewId, asOf, publication.readAt, intent, as);
      if (moved !== null) return moved;
      const stamped = stampCause(cause, verb, as);
      const { record, clause } = publication.commit({
        ...(agentCall !== undefined ? { agentCall } : {}),
        ...approvalOf(approved),
        id: this.nextId(),
        parent: this._cursor,
        ...(correlationId !== undefined ? { correlationId } : {}),
        viewId,
        actorMeta: this.metaFor(viewId), // a layer lands as its own source under its address
        kind: 'cell',
        field: cellFieldLabel(fields), // display-only joint label; the pair is authoritative
        fields: [fields[0], fields[1]],
        value: values,
        cause: stamped,
      }, ({ record, clause }) => this.notifyAdapter(viewId, clause, verb, record.id));
      this.landed(record);
      if (landing === null) {
        if (record.cause.revertOf === undefined && record.cause.replacedBy === undefined) this.noteCleared(viewId, record.id); // an undo takes the selection back, it does not "clear" it; nor does a clear that makes room for a saved picture — the same rule as the point door
        this.activeFilters.delete(viewId); // a cleared cell releases the view's filter
        this.activeFilterCommits.delete(viewId);
      } else {
        this.clearedFilters.delete(viewId); // a live cell speaks for itself: nothing cleared is remembered beside it
        // the record's own (copied, frozen) pair, never the dispatcher's — the point door's rule, and the fold path's shape
        this.activeFilters.set(viewId, { kind: 'cell', fields: [fields[0], fields[1]], value: record.value as CellClause['value'] });
        this.activeFilterCommits.set(viewId, record.id);
        this.noteTravel(record.id, landing.travel);
      }
      // R3 inbound: hand the resolved clause to a mounted adapter to re-render.
      // OUTBOUND — after the act, and unable to fail it (see notifyAdapter).

      return { ok: true, verb, intent, commit: record };
    });
  }

  /**
   * The NEIGHBOURHOOD probe (packet 5): ONE gesture on a node selects the ties
   * INSIDE the set it walks to — the induced subgraph — and lands ONE commit.
   *
   * The act is judged against the table its address names — the EDGES table,
   * because the predicate this walk lands is "both ends are in the set" over
   * the edges, and a clause names columns of the table it is judged against.
   * `field` names one endpoint; the OTHER end is read off the declared
   * relations (`../def/relations.ts`, law 7), never guessed from the rows.
   *
   * The walk runs ONCE, here, over `allRows` at the cursor — so derived
   * columns and the live clauses of the OTHER views on that table are honoured
   * (its own is not: a view is never filtered by itself) — and the answer
   * is recorded WITH its question (`{ seed, derivation, hops, to?, ids }`),
   * because a read at a cursor answers about that cursor and the rows may
   * move. WHICH walk is the act's own `walk` ({@link WalkAsk}) — absent is one
   * hop of ego, and every question is judged askable before a row is read. Rides
   * the `select` verb, the same fold key (`selection:${viewId}`, last-wins per
   * view) and the same clearing rule (`seed: null`), so branching, compare and
   * time travel are untouched by construction.
   */
  private async doNeighbourhoodProbe(
    viewId: string,
    field: string,
    seed: unknown,
    walk: WalkAsk | undefined,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    asOf?: string,
    approved?: Approved,
  ): Promise<DispatchResult> {
    const result = await this.withPublication('select', async (publication): Promise<DispatchResult> => {
      const verb: DispatchVerb = 'select';
      // 1. the view must be declared (R14: needs-view) — a layer address names a declared layer of one.
      if (!this.holdsView(viewId)) {
        return this.reject(verb, intent, this.missingView(verb, viewId), as);
      }
      // 2. the view's own door (R14, the two codes of `probeGuard`) — a walk is a DECLARED
      //    emission kind, implied by nothing (`../links/voice.ts`).
      const guard = this.probeGuard(viewId, 'neighbourhood');
      if (guard) return this.reject(verb, intent, this.gapLedger.file(guard.code, verb, guard.detail, viewId), as);
      // 2b. a walk may not start from a reserved session field (R6), like every other probe.
      if (RESERVED_PROBE_FIELDS.has(field)) {
        return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `field "${field}" is reserved by the session and cannot be selected on`, field), as);
      }
      // 2c'. the node the walk starts from, and the node a path runs to, are each ONE PLAIN VALUE (`doProbe`, 2c)
      const unplainAsk = notOnePlainValue('neighbourhood', { seed, to: walk?.to });
      if (unplainAsk !== null) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `select on "${field}": ${unplainAsk}`, field), as);
      // 2c. the WALK QUESTION must be ASKABLE (R3) — the walk's own door owns those
      //     laws (`./neighbourhood.ts`, `walkRefusal`), and it is read HERE so an
      //     unaskable question is refused before an engine is asked for a single row.
      //     Judged whatever the seed is: the question is either legal or it is not,
      //     and a clear that carried an illegal one still asked something impossible.
      //     The SEED goes last: a `walk` is a payload, and a payload naming its own `seed` may not
      //     quietly move the act — the node the act named is the node that is walked from and recorded.
      const unaskable = walkRefusal({ ...walk, seed });
      if (unaskable !== null) {
        return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, unaskable, field), as);
      }
      // 3. the EDGE: two declared relations at one identity (law 7). Read off the
      //    MAP, in declaration order, so either end names the same walk.
      const table = this.tableFor(viewId); // a layer's own table; the default for a view
      const ends = neighbourhoodEndpoints(this.relationsAt(), table, field);
      if ('rejected' in ends) {
        return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, ends.rejected, field), as);
      }
      const fields = ends.fields;
      // 4. BOTH endpoint columns must be VISIBLE on this branch (R14: needs-column
      //    / needs-backend-data) — the doProbe guard, applied to the pair the map named.
      const cols = await this.effectiveColumnsOf(table);
      if ('rejected' in cols) {
        return this.reject(verb, intent, this.gapLedger.file('needs-backend-data', verb, cols.rejected, field), as);
      }
      for (const end of fields) {
        if (!cols.some((c) => c.name === end)) {
          return this.reject(verb, intent, this.missingColumn(verb, end, table, cols), as);
        }
      }
      // 5. the WALK — once, now, at the cursor. A clear reads no rows: there is no
      //    question to answer, and asking would be an engine call for a null.
      let value: NeighbourhoodValue = null;
      if (seed !== null) {
        // WHY the acting view's OWN clause is left out: a view is never filtered by
        // its own selection (the crossfilter law this package keeps everywhere else
        // — `clausesReaching`, `clientViewIds`). The gesture was made on the graph
        // as this view DRAWS it, so the walk answers about that graph; reading
        // under the last walk would answer about the ego net it left behind, which
        // is not what anybody clicked on.
        const own = this.activeFilters.get(viewId);
        // The walk reads under `clausesOn`, which NARROWS to the clauses this table
        // can judge (`./clausesReaching.ts` · `unjudgeableColumn`) — the law this
        // probe used to keep a private copy of, and now shares with every other
        // read. It judges against the same `effectiveColumnsOf` reading the
        // endpoint check above was made against, so the guard and the walk cannot
        // disagree about what this table has.
        const here = (await this.clausesOn(table)).filter((c) => c !== own);
        const rows = await this.allRows(table, here);
        if ('rejected' in rows) {
          return this.reject(verb, intent, this.gapLedger.file('needs-backend-data', verb, rows.rejected, field), as);
        }
        // ONE door for the live act and a saved picture's re-ask alike — so the CEILING
        // (`NEIGHBOURHOOD_ID_CEILING`) refuses the same walk in both. The question was
        // already judged askable at step 2c, so the only refusal left here is that ceiling:
        // an answer too big to record, which nothing about the declaration can repair.
        const walked = walkNeighbourhood(rows, fields, { ...walk, seed }); // the ACT's seed wins over any the payload carries (step 2c)
        if (!walked.ok) {
          return this.reject(verb, intent, this.gapLedger.file('result-too-large', verb, walked.rejected, field), as);
        }
        // …and so is every id it reached. The ids come from the DATA: an endpoint column holding a list
        // put that list's text into the recorded SQL, unquoted, with no caller involved at all.
        const unplainAnswer = notOnePlainValue('neighbourhood', { ids: walked.body.ids });
        if (unplainAnswer !== null) return this.reject(verb, intent, this.gapLedger.file('guard-failed', verb, `select on "${field}": ${unplainAnswer}`, field), as);
        value = walked.body;
      }
      // 5b. the walk's clause TRAVELS the relations its edges carry, before the commit — the point door's step, the same law
      const landing = value === null ? null : await this.travelFor(viewId, probeClause('neighbourhood', neighbourhoodFieldLabel(fields), value, fields), verb);
      // 6. land ONE cause-tagged commit (commit-on-intent), parented at the CURSOR
      //    (R8 branch-on-act) — the question and its answer in one value. A named position is judged again
      //    here, as doProbe judges it.
      const moved = this.heldGuard(verb, viewId, asOf, publication.readAt, intent, as);
      if (moved !== null) return moved;
      const stamped = stampCause(cause, verb, as);
      const { record, clause } = publication.commit({
        ...(agentCall !== undefined ? { agentCall } : {}),
        ...approvalOf(approved),
        id: this.nextId(),
        parent: this._cursor,
        ...(correlationId !== undefined ? { correlationId } : {}),
        viewId,
        actorMeta: this.metaFor(viewId), // a layer lands as its own source under its address
        kind: 'neighbourhood',
        field: neighbourhoodFieldLabel(fields), // display-only joint label; the pair is authoritative
        fields: [fields[0], fields[1]],
        value,
        cause: stamped,
      }, ({ record, clause }) => this.notifyAdapter(viewId, clause, verb, record.id));
      this.landed(record);
      if (landing === null) {
        if (record.cause.revertOf === undefined && record.cause.replacedBy === undefined) this.noteCleared(viewId, record.id); // an undo takes the selection back, it does not "clear" it — the same rule as the point door
        this.activeFilters.delete(viewId);
        this.activeFilterCommits.delete(viewId);
      } else {
        this.clearedFilters.delete(viewId);
        // the record's own (copied, frozen) walk, never the payload's — the point door's rule
        this.activeFilters.set(viewId, probeClause('neighbourhood', neighbourhoodFieldLabel(fields), record.value, fields));
        this.activeFilterCommits.set(viewId, record.id);
        this.noteTravel(record.id, landing.travel);
      }
      // R3 inbound: hand the resolved clause to a mounted adapter to re-render.
      // OUTBOUND — after the act, and unable to fail it (see notifyAdapter).

      return { ok: true, verb, intent, commit: record };
    });
    if (result.ok && result.commit && seed !== null) settleWalk(this, result.commit);
    return result;
  }

  /**
   * `reencode` — rebind a view's visual CHANNEL to a different data field (the
   * 8th dispatch verb; SPEC Q6, orchestrator-adjudicated). A state-changing
   * transition, same class as `doProbe`: one cause-tagged commit, parented at
   * the cursor (R8 branch-on-act), folded by `rebuildFold` on `seek`.
   *
   * Lands under the `encoding:${viewId}` synthetic identity (mirrors
   * `doAnnotate`'s `annotation:${actor}` / `declareAnalysis`'s `analysis:${id}`
   * pattern above) rather than a new `CommitRecord.kind` — `field` carries the
   * CHANNEL, `value` carries the target field name, both plain strings.
   */
  /**
   * The guards every reencode shares: a declared view with an encoding
   * surface, channels it declares, columns visible on this branch. Returns the
   * branch-scoped columns (the validator's facets come from them) or the gap.
   */
  private async reencodeGuards(viewId: string, pairs: readonly (readonly [string, string])[]): Promise<{ readonly cols: readonly ResolvedColumn[] } | { readonly gap: RefusalGap }> {
    // 1. the view must be declared (R14: needs-view).
    if (!this.holdsView(viewId)) {
      return { gap: this.missingView('reencode', viewId) };
    }
    // 1b. a LAYER's bindings are declared on the layer and stay so in this version: the encoding fold
    //     (initial seeds, fits, effective, follows) is per VIEW. The frame now folds shared scales, but
    //     RE-ENCODING one layer of a frame is still its own packet (../def/README.md, "The frame",
    //     not-in-this-version) — a rebind would have to move the frame's domain with it.
    if (this.placeOf(viewId)!.layer !== undefined) {
      return { gap: this.gapLedger.file('guard-failed', 'reencode', `"${viewId}" is a layer — its bindings are declared on the layer and cannot be re-encoded; reencode names the view`, viewId) };
    }
    // 2. the view must declare an encoding surface at all (R14: guard-failed —
    //    never guess a channel vocabulary for an undeclared chart kind).
    const decl = this.runtime.views.get(viewId)!.encoding;
    if (!decl) {
      return { gap: this.gapLedger.file('guard-failed', 'reencode', `view "${viewId}" declares no encoding surface`, viewId) };
    }
    if (pairs.length === 0) {
      return { gap: this.gapLedger.file('guard-failed', 'reencode', `a binding set for "${viewId}" names no channel`, viewId) };
    }
    // 3. every channel must be valid for this view's declared chart kind (R14: guard-failed).
    for (const [channel] of pairs) {
      if (!decl.channels.includes(channel)) {
        return {
          gap: this.gapLedger.file('guard-failed', 'reencode', `view "${viewId}" (${decl.chartKind}) has no "${channel}" channel — valid: ${decl.channels.join(', ')}`, channel),
        };
      }
    }
    // 4. every field must be a column VISIBLE on this branch (R14: needs-column /
    //    needs-backend-data) — branch-scoped, same guard as doProbe step 3: a
    //    materialized column absent from the cursor's fold honestly gap-rejects.
    const cols = await this.effectiveColumnsOf(this.defaultTable);
    if ('rejected' in cols) {
      return { gap: this.gapLedger.file('needs-backend-data', 'reencode', cols.rejected, pairs[0]![1]) };
    }
    for (const [, field] of pairs) {
      if (!cols.some((c) => c.name === field)) {
        return { gap: this.missingColumn('reencode', field, this.defaultTable, cols) };
      }
    }
    // 5. a channel this view FOLLOWS belongs to the edge (encoding links): its own rebind is refused with the sentence that names the edge
    const followed = this.effectiveEncodings(this.runtime.encoding.facetsOf(this.defaultTable, cols)).get(viewId)!.followed; // the view has a surface (step 2)
    for (const [channel] of pairs) {
      const f = followed[channel];
      if (f !== undefined) return { gap: this.gapLedger.file('guard-failed', 'reencode', followSentence(viewId, channel, f), channel) };
    }
    return { cols };
  }

  /** Land one `encoding:` commit (single channel, or the `*`-marked binding set) and fold it live. */
  private landEncoding(publication: PublicationScope, viewId: string, field: string, value: unknown, next: Bindings, cause: Cause, as: Actor | undefined, correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): CommitRecord {
    const stamped = stampCause(cause, 'reencode', as);
    const { record } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: this.nextId(),
      parent: this._cursor, // R8 branch-on-act: a reencode from a past cursor branches, exactly like doProbe
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId: encodingViewId(viewId),
      // STABLE source identity (BR-1 root-cause fix): `encoding:${viewId}` is
      // ONE registry source shared by every reencode of the view, so its meta
      // must not vary by actor — an actor-dependent meta made the SECOND
      // actor's reencode (or an undo/bring-over executed by another actor)
      // throw SourceRegistryError. WHO acted lives in the cause (requestedBy),
      // exactly as doProbe does with the view's declared meta above.
      actorMeta: this.runtime.views.get(viewId)!.meta,
      kind: 'point',
      field,
      value,
      cause: stamped,
    });
    this.landed(record);
    this.activeEncodings.set(viewId, Object.freeze({ ...(this.activeEncodings.get(viewId) ?? {}), ...next }));
    this.noteFoldCommits(this.activeEncodingCommits, viewId, Object.keys(next), record.id); // R4: live, for the same reason activeFilterCommits is — a fold only right after a seek is not a fold
    return record;
  }

  private async doReencode(
    viewId: string,
    channel: string,
    field: string,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    approved?: Approved,
  ): Promise<DispatchResult> {
    return this.withPublication('reencode', async (publication) => {
      const guarded = await this.reencodeGuards(viewId, [[channel, field]]);
      if ('gap' in guarded) return this.reject('reencode', intent, guarded.gap, as);
      // 5. the encoding plane's ONE validator (src/encoding): the channel's
      //    requirement, the built-in absence law and the def's business rules,
      //    judged on the RESULTING bindings (so a two-column rule sees the whole
      //    chart) and against the other views' bindings (dashboard scope). A
      //    refusal is a gap with the sentence — the same sentence the build door
      //    throws and the picker greys with. Under the coerce policy a named
      //    coercer may take the binding instead; the coercion rides the result.
      const judged = this.judgeBindings(viewId, { ...this.viewEncodings(viewId), [channel]: field }, [channel], guarded.cols);
      if (refuses(judged)) return this.reject('reencode', intent, this.refusalGap(judged, field), as);
      // 6. land ONE cause-tagged commit (commit-on-intent). An approval's position is judged again here, with
      //    nothing awaited before the commit: the reads above may have let another act land.
      const moved = this.heldGuard('reencode', viewId, approved?.asOf, publication.readAt, intent, as);
      if (moved !== null) return moved;
      const record = this.landEncoding(publication, viewId, channel, field, { [channel]: field }, cause, as, correlationId, agentCall, approved);
      return { ok: true, verb: 'reencode', intent, commit: record, reencoded: { viewId, channel, field }, ...(judged.length > 0 ? { coerced: judged } : {}) };
    });
  }

  /**
   * Several channels in ONE act (encoding plane): judged as a whole — a swap
   * never passes through an illegal middle state — and landed as ONE commit
   * (`field` = the `*` marker, `value` = the map), which folds into one key per
   * channel so undo restores every channel and compare sees each.
   */
  private async doReencodeSet(
    viewId: string,
    bindings: Readonly<Record<string, string>>,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    approved?: Approved,
  ): Promise<DispatchResult> {
    return this.withPublication('reencode', async (publication) => {
      const pairs = Object.entries(bindings).map(([channel, field]) => [channel, field] as const);
      if (pairs.some(([, field]) => typeof field !== 'string')) {
        return this.reject('reencode', intent, this.gapLedger.file('guard-failed', 'reencode', `a binding set maps every channel to a column name`, viewId), as);
      }
      const guarded = await this.reencodeGuards(viewId, pairs);
      if ('gap' in guarded) return this.reject('reencode', intent, guarded.gap, as);
      const judged = this.judgeBindings(viewId, { ...this.viewEncodings(viewId), ...bindings }, Object.keys(bindings), guarded.cols);
      if (refuses(judged)) return this.reject('reencode', intent, this.refusalGap(judged, viewId), as);
      // an approval's position, judged again just before the commit (`doReencode`, step 6)
      const moved = this.heldGuard('reencode', viewId, approved?.asOf, publication.readAt, intent, as);
      if (moved !== null) return moved;
      const record = this.landEncoding(publication, viewId, ENCODING_SET_FIELD, { ...bindings }, bindings, cause, as, correlationId, agentCall, approved);
      return { ok: true, verb: 'reencode', intent, commit: record, reencoded: { viewId, bindings }, ...(judged.length > 0 ? { coerced: judged } : {}) };
    });
  }

  /** The refusal as a gap: every refusing sentence (an explainer's prose when it added one), the law first. */
  private refusalGap(judged: readonly EncodingProblem[], target: string): GapRow {
    const sentence = judged.filter((p) => p.severity === 'refused').map((p) => p.explained ?? p.sentence).join('; ');
    return this.gapLedger.file('guard-failed', 'reencode', sentence, target);
  }

  /** Fold one prose commit: a record sets the slot; null puts the def's own words back (or clears the slot when the def had none). */
  private foldProse(viewId: string, slot: ProseSlot, record: ProseRecord | null): void {
    const slots = this.activeProse.get(viewId) ?? new Map<ProseSlot, ProseRecord>();
    if (record !== null) slots.set(slot, record);
    else {
      const declared = this.runtime.prose.get(viewId)?.[slot];
      if (declared !== undefined) slots.set(slot, declared);
      else slots.delete(slot);
    }
    this.activeProse.set(viewId, slots);
  }

  /** Fold one proposal-lane commit: the latest proposal per slot is the one on the table (a decline carries the id it answers). */
  private foldProposal(viewId: string, slot: ProseSlot, value: ProseProposal, commitId: string): void {
    const slots = this.activeProposals.get(viewId) ?? new Map<ProseSlot, ProseProposal & { readonly proposal: string }>();
    slots.set(slot, { ...value, proposal: value.proposal ?? commitId });
    this.activeProposals.set(viewId, slots);
  }

  /** Every proposal on the table for a view, its status DERIVED: accepted when the slot's live words came from it. */
  private proposalsOf(viewId: string): ProposalStatus[] {
    const slots = this.activeProposals.get(viewId);
    if (slots === undefined) return [];
    return PROSE_SLOTS.filter((slot) => slots.has(slot)).map((slot) => {
      const p = slots.get(slot)!;
      const live = this.activeProse.get(viewId)?.get(slot);
      const status: ProposalStatus['status'] = live?.author.acceptedFrom === p.proposal ? 'accepted' : p.status;
      return { slot, proposal: p.proposal, record: p.record, status, by: p.by, ...(p.reason !== undefined ? { reason: p.reason } : {}) };
    });
  }

  /** The guards a propose / accept / decline share: a declared view and a real slot. */
  private proseGuards(viewId: string, slot: ProseSlot, op: 'describe'): RefusalGap | null {
    if (viewId !== DASHBOARD_PROSE_ID && !isNoteSubject(viewId) && !this.holdsView(viewId)) return this.missingView(op, viewId, `no declared view "${viewId}" — the prose subjects are a declared view, "dashboard", or a note ("note:<id>")`);
    if (!(PROSE_SLOTS as readonly string[]).includes(slot)) return this.gapLedger.file('guard-failed', op, `"${String(slot)}" is not a prose slot — the slots are ${PROSE_SLOTS.join(', ')}`, String(slot));
    if (isNoteSubject(viewId) && slot !== 'title' && slot !== 'caption') return this.gapLedger.file('guard-failed', op, `a note carries a title and a caption — "${slot}" is not a note slot`, slot);
    return null;
  }

  /**
   * The world a prose record is judged against at dispatch, from the columns
   * already in hand.
   *
   * Every member of this world that comes from the MAP — the columns, the
   * declared analyses, the views with an encoding surface — is global, because
   * the map does not move with the walker. The one member that comes from the
   * TRACE, the commits a `refs[].commit` may cite, is scoped to THIS POSITION:
   * a citation is a claim about evidence, and a commit on another branch is
   * evidence these words never stood in front of. The bookmark and picture ids
   * beside it stay whole-store on purpose — those are names on records that are
   * dashboard-wide by design, not moments on this walk.
   *
   * The off-branch commits are gathered too, and never admitted: they only pick
   * the refusal's sentence, so a writer is told "it is on another branch"
   * rather than the untrue "the log does not hold it".
   */
  private proseWorld(cols: readonly ResolvedColumn[], mode: 'set' | 'proposal'): ProseWorld & { readonly mode: 'set' | 'proposal' } {
    // the ids come straight off the stores: `bookmarks()` / `saved()` would sort and copy every
    // record on EVERY describe and every proposal, and the answer is the same set of ids.
    // The names ride along for the refusal sentence — one pass, no copies.
    const bookmarks = new Set<string>();
    const bookmarkNames: string[] = [];
    const bookmarkCommits = new Map<string, string>();
    for (const t of this.runtime.bookmarks.list) {
      bookmarks.add(t.id);
      bookmarkNames.push(t.name);
      bookmarkCommits.set(t.id, t.commitId);
    }
    const saved = new Set<string>();
    const savedNames: string[] = [];
    for (const c of this.runtime.saved.list) {
      saved.add(c.id);
      savedNames.push(c.name);
    }
    const commits = new Set(this.branchPath(this._cursor).map((r) => r.id));
    const commitsElsewhere = new Set<string>();
    for (const r of this.log.records) if (!commits.has(r.id)) commitsElsewhere.add(r.id);
    return {
      columns: new Set(cols.map((c) => c.name)),
      analyses: new Set(this.runtime.analyses.keys()),
      // every address with a surface, layers included: a layer declares the same chartKind and channels a view does, so it has as much to derive from
      surfaced: surfacedAddressesOf(this.runtime.views.values()),
      commits,
      commitsElsewhere,
      // a ref links a record's ID, not its name — that is why renaming a bookmark or a picture never breaks a note
      bookmarks,
      bookmarkNames,
      // a claim is made about a commit: one on a bookmark is refused, naming the commit it marks (`../prose/claimDoor.ts`)
      bookmarkCommits,
      saved,
      savedNames,
      // a claim names a table readable here, or none when there is only one (`../prose/claimDoor.ts`)
      tables: this.tablesAt(),
      mode,
    };
  }

  /** Land one prose-lane commit (a slot's words, or its proposal lane) and fold it live. */
  private landProse(publication: PublicationScope, viewId: string, field: string, value: unknown, cause: Cause, as: Actor | undefined, correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): CommitRecord {
    const stamped = stampCause(cause, 'describe', as);
    const { record: commit } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: this.nextId(),
      parent: this._cursor,
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId: `${PROSE_VIEW_PREFIX}${viewId}`,
      actorMeta: this.holdsView(viewId) ? this.metaFor(viewId) : isNoteSubject(viewId) ? NOTE_ACTOR_META : DASHBOARD_ACTOR_META,
      kind: 'point',
      field,
      value,
      cause: stamped,
    });
    this.landed(commit);
    return commit;
  }

  /** PROPOSE: the record lands in the slot's proposal lane (status open), judged by the same laws — never as the live words. */
  private async doPropose(viewId: string, slot: ProseSlot, record: ProseRecord | null, cause: Cause, as: Actor | undefined, intent: DispatchResult['intent'], correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): Promise<DispatchResult> {
    return this.withPublication('describe', async (publication) => {
      const gap = this.proseGuards(viewId, slot, 'describe');
      if (gap !== null) return this.reject('describe', intent, gap, as);
      if (record === null) return this.reject('describe', intent, this.gapLedger.file('guard-failed', 'describe', `a proposal for "${viewId}".${slot} needs a record — null is not a proposal`, slot), as);
      const cols = await this.effectiveColumnsOf(this.tableFor(viewId)); // a layer's words are judged against the columns it reads
      if ('rejected' in cols) return this.reject('describe', intent, this.gapLedger.file('needs-backend-data', 'describe', cols.rejected, viewId), as);
      const problems = validateProseRecord(viewId, slot, record, this.proseWorld(cols, 'proposal'));
      if (proseRefuses(problems)) return this.reject('describe', intent, this.gapLedger.file('guard-failed', 'describe', problems.map((p) => p.sentence).join('; '), slot), as);
      const by = stampCause(cause, 'describe', as).requestedBy;
      const value: ProseProposal = { record, status: 'open', by };
      // an approval's position is judged again here, with nothing awaited before the commit
      const moved = this.heldGuard('describe', viewId, approved?.asOf, publication.readAt, intent, as);
      if (moved !== null) return moved;
      const commit = this.landProse(publication, viewId, `${slot}${PROPOSAL_LANE}`, value, cause, as, correlationId, agentCall, approved);
      this.foldProposal(viewId, slot, value, commit.id);
      const proposed = this.proposalsOf(viewId).find((p) => p.slot === slot)!;

      return { ok: true, verb: 'describe', intent, commit, proposed };
    });
  }

  /** ACCEPT: the open proposal's record lands on the slot with `author.acceptedFrom` = the proposing commit — one commit, and the proposal reads accepted. */
  private async doAccept(viewId: string, slot: ProseSlot, proposalId: string, cause: Cause, as: Actor | undefined, intent: DispatchResult['intent'], correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): Promise<DispatchResult> {
    return this.withPublication('describe', async (publication) => {
      const gap = this.proseGuards(viewId, slot, 'describe');
      if (gap !== null) return this.reject('describe', intent, gap, as);
      const open = this.activeProposals.get(viewId)?.get(slot);
      const derived = this.proposalsOf(viewId).find((p) => p.slot === slot)?.status; // accepted is derived from the live words
      if (open === undefined || open.proposal !== proposalId || derived !== 'open') {
        return this.reject('describe', intent, this.gapLedger.file('guard-failed', 'describe', fillProse(PROSE_SENTENCES.noProposal, { view: viewId, slot, proposal: proposalId }), slot), as);
      }
      const acceptedBy = stampCause(cause, 'describe', as).requestedBy;
      const record: ProseRecord = { ...open.record, author: { ...open.record.author, acceptedFrom: proposalId, acceptedBy } };
      const table = this.tableFor(viewId); // the same table the propose door judged against — a layer's words are judged against the columns it reads
      const cols = await this.effectiveColumnsOf(table);
      /* v8 ignore next 2 -- an open proposal exists only where the columns could be listed when it was proposed; a provider that answered then and refuses now is a mid-session engine failure this door cannot exercise */
      if ('rejected' in cols) return this.reject('describe', intent, this.gapLedger.file('needs-backend-data', 'describe', cols.rejected, viewId), as);
      // an approval's position is judged again here, with nothing awaited before the commit
      const moved = this.heldGuard('describe', viewId, approved?.asOf, publication.readAt, intent, as);
      if (moved !== null) return moved;
      const commit = this.landProse(publication, viewId, slot, record, cause, as, correlationId, agentCall, approved);
      this.foldProse(viewId, slot, record);
      const described = this.proseOf(viewId, this.runtime.encoding.facetsOf(table, cols), undefined, await this.claimChecksHere()).find((p) => p.slot === slot)!; // the slot was just set
      const proposed = this.proposalsOf(viewId).find((p) => p.slot === slot)!;

      return { ok: true, verb: 'describe', intent, commit, described, proposed };
    });
  }

  /** DECLINE: a `declined` value with its reason lands in the lane, answering the open proposal — the words never land. */
  private async doDecline(viewId: string, slot: ProseSlot, decline: { readonly proposal: string; readonly reason: string }, cause: Cause, as: Actor | undefined, intent: DispatchResult['intent'], correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): Promise<DispatchResult> {
    return this.withPublication('describe', async (publication) => {
      const gap = this.proseGuards(viewId, slot, 'describe');
      if (gap !== null) return this.reject('describe', intent, gap, as);
      const open = this.activeProposals.get(viewId)?.get(slot);
      const derived = this.proposalsOf(viewId).find((p) => p.slot === slot)?.status;
      if (open === undefined || open.proposal !== decline.proposal || derived !== 'open') {
        return this.reject('describe', intent, this.gapLedger.file('guard-failed', 'describe', fillProse(PROSE_SENTENCES.noProposal, { view: viewId, slot, proposal: decline.proposal }), slot), as);
      }
      if (typeof decline.reason !== 'string' || decline.reason.trim().length === 0) {
        return this.reject('describe', intent, this.gapLedger.file('guard-failed', 'describe', fillProse(PROSE_SENTENCES.declineReason, { view: viewId, slot }), slot), as);
      }
      const by = stampCause(cause, 'describe', as).requestedBy;
      const value: ProseProposal = { record: open.record, status: 'declined', proposal: decline.proposal, by, reason: decline.reason };
      // nothing was awaited since the act door judged an approval's position, so that judgement still stands at this commit
      const commit = this.landProse(publication, viewId, `${slot}${PROPOSAL_LANE}`, value, cause, as, correlationId, agentCall, approved);
      this.foldProposal(viewId, slot, value, commit.id);
      const proposed = this.proposalsOf(viewId).find((p) => p.slot === slot)!;

      return { ok: true, verb: 'describe', intent, commit, proposed };
    });
  }

  /**
   * The CHECK of every ref of every slot at the cursor whose record carries a
   * claim, keyed by `claimKey(subject, slot)` — derived here, at a read, never
   * stored (`./claims/README.md`). Reads counts at the cited positions; never
   * moves the cursor and lands nothing. No ref at the cursor = an empty map
   * and no work. A record without a claim is served as it always was unless a
   * ref names something the session no longer holds — a lookup per ref, no
   * fold and no lineage (`./claims/checkClaims.ts` · `held`).
   */
  private async claimChecksHere(): Promise<ReadonlyMap<string, readonly ClaimCheck[]>> {
    const citing = citingSubjectsAt(this.activeProse);
    const subjects = claimSubjectsAt(this.log.records, this._cursor, this.activeProse);
    if (citing.length === 0 && subjects.length === 0) return NO_CHECKS;
    const port = this.claimPort();
    const broken = this.claimChecker.held(citing, port);
    if (subjects.length === 0) return broken;
    const claimed = await this.claimChecker.check(subjects, port);
    return broken.size === 0 ? claimed : new Map([...broken, ...claimed]);
  }

  /** What the claim reader may ask of this session: facts of the record and one count, nothing that moves or lands. */
  private claimPort(): ClaimPort {
    return {
      defaultTable: this.defaultTable,
      tables: this.runtime.tables,
      commit: (id) => recordById(this.log, id as string), // the log's own index: a stored id that is not a string is simply not a key
      bookmark: (id) => this.runtime.bookmarks.list.find((b) => b.id === id)?.commitId,
      savedHeld: (id) => this.runtime.saved.list.some((p) => p.id === id),
      tableNow: (table) => {
        // a name no table has: not declared, and no act cut one on any branch
        if (!this.runtime.tables.includes(table) && !this.runtime.derivedTables.all().some((t) => t.name === table)) return undefined;
        return {
          ...this.position.tableDataOf(table),
          // an aggregate's table is not declared; an act-filled one is declared with `filledBy`
          computed: !this.runtime.tables.includes(table) || this.runtime.def.data[table]?.filledBy !== undefined,
          derivedColumns: new Set(this.runtime.derived.forTable(table).map((c) => c.name)),
        };
      },
      clausesAt: (id, table) => this.clausesAtTip(id, table),
      // every selection in force there, a layer's on another table too: a relation can carry it to this table
      relationFilterAt: (id, table) =>
        filterTravelsTo(table, this.selectionsAtTip(id).map(({ viewId, clause }) => ({ table: this.tableFor(viewId), clause })), this.relationsAt(), (t, c) => this.judgeableOn(t, [...c])),
      judgeable: (table, clauses) => this.judgeableOn(table, [...clauses]),
      count: (table, clauses, extent) => this.selectedCount(table, clauses, extent),
    };
  }

  /** The live selections as JSON-safe data — what a caption's basis is compared against. */
  private filtersNow(): Readonly<Record<string, unknown>> {
    return Object.fromEntries([...this.activeFilters.entries()].map(([viewId, clause]) => [viewId, { ...clause }]));
  }

  /** Every slot a view carries at the cursor, in slot order, each with its staleness judged against what is on screen. */
  private proseOf(viewId: string, facets: readonly ColumnFacet[], shared?: ProseWorldNow, checks?: ReadonlyMap<string, readonly ClaimCheck[]>): ProseStatus[] {
    const slots = this.activeProse.get(viewId);
    if (slots === undefined || slots.size === 0) return [];
    const place = this.placeOf(viewId); // undefined for the dashboard subject and a note — neither binds anything, and neither has a surface
    const surface = place === undefined ? undefined : surfaceOf(place, viewId); // a layer's own, never the frame's
    const now = {
      ...(shared ?? this.proseWorldNow(facets)),
      encodings: this.proseEncodingsNow(viewId, facets),
      ...(surface !== undefined ? { surface } : {}),
    };
    return PROSE_SLOTS.filter((slot) => slots.has(slot)).map((slot) => proseStatus(slot, slots.get(slot)!, now, checks?.get(claimKey(viewId, slot))));
  }

  /** The part of the staleness world every subject shares at one cursor — built once per overview, not once per note. */
  private proseWorldNow(facets: readonly ColumnFacet[]): ProseWorldNow {
    return { filters: this.filtersNow(), columns: new Set(facets.map((f) => f.field)), analyses: new Set(this.runtime.analyses.keys()) };
  }

  /** The notes with words at the cursor: a note whose every slot went back to nothing is gone (its commits stay). */
  private notesInfo(facets: readonly ColumnFacet[], checks: ReadonlyMap<string, readonly ClaimCheck[]>): NoteInfo[] {
    const out: NoteInfo[] = [];
    const shared = this.proseWorldNow(facets);
    for (const subject of this.activeProse.keys()) {
      if (!isNoteSubject(subject)) continue;
      const prose = this.proseOf(subject, facets, shared, checks);
      if (prose.length === 0) continue;
      out.push({ id: subject.slice(NOTE_PROSE_PREFIX.length), prose, proposals: this.proposalsOf(subject) });
    }
    return out;
  }

  /** What a prose subject SHOWS at the cursor: a layer's declared bindings, a surfaced view's effective bindings, an unsurfaced view's own, the dashboard's nothing. */
  private proseEncodingsNow(viewId: string, facets: readonly ColumnFacet[]): Readonly<Record<string, string>> {
    const place = this.placeOf(viewId);
    if (place === undefined) return {}; // the dashboard or a note — both bind nothing, so neither has a surface to read (proseGuards admits no other unknown id)
    // a LAYER's bindings are the ones the fold carries under ITS address — the declared `initial`,
    // which no `reencode` can move. Reading the VIEW's fold here (the line below) would report every
    // layer's words stale the instant they were written.
    if (place.layer !== undefined) return this.viewEncodings(viewId);
    return place.view.encoding !== undefined ? this.effectiveEncodings(facets).get(viewId)!.bindings : this.viewEncodings(viewId);
  }

  /**
   * The `describe` verb (the prose plane's dispatch door): one slot of one
   * view set to a record — judged by the one prose validator against the
   * columns on this branch and the declared analyses, refused as a gap with
   * the sentence — or null, back to the def's own words. One commit under
   * `prose:${viewId}`, field = the slot, last-wins per slot; undo restores
   * the prior words, seek shows whatever was said at that point.
   */
  private async doDescribe(
    viewId: string,
    slot: ProseSlot,
    record: ProseRecord | null,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    approved?: Approved,
  ): Promise<DispatchResult> {
    return this.withPublication('describe', async (publication) => {
      const gap = this.proseGuards(viewId, slot, 'describe');
      if (gap !== null) return this.reject('describe', intent, gap, as);
      const table = this.tableFor(viewId); // a layer's words are judged against the columns it reads
      const cols = await this.effectiveColumnsOf(table);
      if ('rejected' in cols) return this.reject('describe', intent, this.gapLedger.file('needs-backend-data', 'describe', cols.rejected, viewId), as);
      if (record !== null && record.author.kind === 'humanEdited' && record.basis !== undefined) {
        // a person edited an agent's words looking at THIS screen: the basis keeps the keys the agent stated,
        // re-stamped to what is on screen now — so the edit is judged fresh, and goes stale on its own terms
        const effective = this.proseEncodingsNow(viewId, this.runtime.encoding.facetsOf(table, cols));
        const { editedFrom: prior, ...stated } = record.basis; // the agent's ORIGINAL evidence survives every edit, kept once — never nested
        record = {
          ...record,
          basis: {
            ...stated,
            ...(stated.encodings !== undefined ? { encodings: effective } : {}),
            ...(stated.filters !== undefined ? { filters: this.filtersNow() } : {}),
            atCommit: this._cursor,
            editedFrom: prior ?? stated,
          },
        };
      }
      if (record !== null) {
        const problems = validateProseRecord(viewId, slot, record, this.proseWorld(cols, 'set'));
        if (proseRefuses(problems)) {
          return this.reject('describe', intent, this.gapLedger.file('guard-failed', 'describe', problems.map((p) => p.sentence).join('; '), slot), as);
        }
      }
      // an approval's position is judged again here, with nothing awaited before the commit
      const moved = this.heldGuard('describe', viewId, approved?.asOf, publication.readAt, intent, as);
      if (moved !== null) return moved;
      const commit = this.landProse(publication, viewId, slot, record, cause, as, correlationId, agentCall, approved);
      this.foldProse(viewId, slot, record);
      const described = this.proseOf(viewId, this.runtime.encoding.facetsOf(table, cols), undefined, await this.claimChecksHere()).find((p) => p.slot === slot) ?? null;

      return { ok: true, verb: 'describe', intent, commit, described };
    });
  }

  /** The last effective map, keyed by what it depends on (the folds, the graph, the columns). */
  private effectiveMemo: { readonly key: string; readonly value: ReadonlyMap<string, EffectiveEncoding> } | undefined;

  /** The link graph at the cursor: the def's materialized graph with the edited edges laid over it. */
  private currentGraph(): LinkGraph {
    // the relations ride along so an EDITED edge says why it crosses tables exactly as the base's do (`LinkEdge.via`)
    return applyLinkOverrides(this.runtime.links, this.activeLinks, this.runtime.relations);
  }

  /**
   * Every view's EFFECTIVE encoding under the link graph — the encoding kind
   * of edge, read through, never landed. Two passes: (1) each view's own fold
   * plus the channels it follows, ONE HOP — a follow reads the source's OWN
   * fold, never a binding the source is itself following, so two views may
   * point at each other and no cycle can form; where two edges reach one
   * channel, graph order decides (last wins); (2) each followed channel judged
   * by the TARGET's own rules through the one validator, against the other
   * views' effective bindings — a refused follow leaves the view's own binding
   * in place and reports the sentence. Reported, never filed: this is the lint
   * door running continuously, not a refused act.
   */
  private effectiveEncodings(facets: readonly ColumnFacet[]): ReadonlyMap<string, EffectiveEncoding> {
    const key = JSON.stringify([[...this.activeEncodings.entries()], [...this.activeLinks.entries()], facets.map((f) => [f.field, f.type, f.role, f.scale])]);
    if (this.effectiveMemo?.key === key) return this.effectiveMemo.value;
    const { rules, ports } = this.runtime.encoding;
    const out = computeEffectiveEncodings({
      views: this.runtime.views,
      graph: this.currentGraph(),
      facets,
      ownBindings: (viewId) => this.viewEncodings(viewId),
      rules,
      ports,
    });
    this.effectiveMemo = { key, value: out };
    return out;
  }

  /** The last verdicts per ADDRESS (a view, or one of its layers), keyed by what they depend on — a poll between acts costs nothing. */
  private readonly fitsMemo = new Map<string, { readonly key: string; readonly fits: Readonly<Record<string, readonly Fit[]>> }>();

  /** What a set of verdicts depends on, spelled once for the view's and the layer's: the bindings judged, the other places' bindings, the graph, the columns. */
  private fitsKey(bindings: Bindings, others: Record<string, Bindings>, facets: readonly ColumnFacet[]): string {
    return JSON.stringify([bindings, others, [...this.activeLinks.entries()], facets.map((f) => [f.field, f.type, f.role, f.scale])]);
  }

  /** One view's verdicts, recomputed only when its bindings, the other views' bindings, or the columns changed. */
  private fitsOfView(viewId: string, surface: ViewEncodingDecl, facets: readonly ColumnFacet[]): Readonly<Record<string, readonly Fit[]>> {
    const effective = this.effectiveEncodings(facets).get(viewId)!; // every view with a surface has an entry
    const bindings = effective.bindings;
    const others = this.bindingsOfOthers(viewId, facets);
    const key = this.fitsKey(bindings, others, facets);
    const hit = this.fitsMemo.get(viewId);
    if (hit !== undefined && hit.key === key) return hit.fits;
    const { rules, ports } = this.runtime.encoding;
    const fits = fitsWithFollows({ viewId, view: surface, bindings, facets, others, rules, ports, followed: effective.followed });
    this.fitsMemo.set(viewId, { key, fits });
    return fits;
  }

  /**
   * ONE LAYER's verdicts — the twin above asked of a layer, memoized under the
   * layer's ADDRESS. Three things differ, each because a layer is a PLACE and
   * not a node of the encoding graph:
   *
   *   - the facets are the LAYER's table's, handed in by the caller: a column
   *     the layer cannot draw is not a candidate for its channels, and judging
   *     it against `columns[defaultTable]` was the bug this closes;
   *   - its bindings are the ones the fold now carries under its address — its
   *     declared `initial`, which no `reencode` can move;
   *   - nothing is FOLLOWED (`followed: {}`): an encoding edge reaches a view,
   *     never a layer, so no channel here belongs to an edge.
   */
  private fitsOfLayer(address: string, surface: ViewEncodingDecl, facets: readonly ColumnFacet[], others: Record<string, Bindings>): Readonly<Record<string, readonly Fit[]>> {
    const bindings = this.viewEncodings(address);
    const key = this.fitsKey(bindings, others, facets);
    const hit = this.fitsMemo.get(address);
    if (hit !== undefined && hit.key === key) return hit.fits;
    const { rules, ports } = this.runtime.encoding;
    const fits = fitsWithFollows({ viewId: address, view: surface, bindings, facets, others, rules, ports, followed: {} });
    this.fitsMemo.set(address, { key, fits });
    return fits;
  }

  /**
   * The layers one view carries, as the overview serves them: the declared
   * facts from their one owner (`./layers.ts` · `layerInfosOf`, `initial`
   * among them) with the encoding plane's verdicts for each beside them —
   * judged against the LAYER's own table, and absent when this cursor has no
   * columns for that table at all (a minted table before its act lands; see
   * {@link LayerInfo.fits}).
   *
   * `others` stays the VIEWS' bindings: `bindingsOfOthers` is per view because
   * a dashboard-scoped two-column rule is about the cockpit, and a layer is one
   * more place on it — asked at an address no view answers to, it names every
   * one of them.
   */
  private layerInfosAt(view: ViewDecl, columns: Readonly<Record<string, readonly ColumnFacet[]>>, defaultFacets: readonly ColumnFacet[]): readonly LayerInfo[] {
    const declared = layerInfosOf(view); // the declared facts, from their one owner
    // index-aligned with `declared` by construction: both are maps over `view.layers`, in declaration order
    return layerAddressesOf(view).map(([address, layer], i) => {
      const facets = columns[layer.table];
      if (facets === undefined) return declared[i]!; // nothing to judge against — and nothing claimed
      const surface: ViewEncodingDecl = { viewId: address, chartKind: layer.chartKind, channels: layer.channels };
      return { ...declared[i]!, fits: this.fitsOfLayer(address, surface, facets, this.bindingsOfOthers(address, defaultFacets)) };
    });
  }

  /** The other views' bindings ON SCREEN (effective under the link graph) — what a dashboard-scoped rule must read. */
  private bindingsOfOthers(viewId: string, facets: readonly ColumnFacet[]): Record<string, Bindings> {
    const effective = this.effectiveEncodings(facets);
    const others: Record<string, Bindings> = {};
    for (const [id, view] of this.runtime.views) if (id !== viewId && view.encoding !== undefined) others[id] = effective.get(id)!.bindings; // every surfaced view has an entry
    return others;
  }

  /** One view's would-be bindings judged by the plane's validator, with the default table's facets. */
  private judgeBindings(viewId: string, bindings: Bindings, changed: readonly string[], cols: readonly ResolvedColumn[]) {
    const { rules, ports } = this.runtime.encoding;
    const facets = this.runtime.encoding.facetsOf(this.defaultTable, cols);
    return validateBindings({
      view: this.runtime.views.get(viewId)!.encoding!,
      bindings,
      facets,
      others: this.bindingsOfOthers(viewId, facets),
      rules,
      ports,
      changed,
    });
  }

  private doAnnotate(
    target: string,
    note: string,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    approved?: Approved,
    finding?: FindingAct,
  ): DispatchResult {
    return this.withPublication('annotate', (publication) => {
      // Free text remains inert. Only a separately validated finding is stored as structured commit data.
      // Its `field` names WHAT it annotates (a commit id, a view, a column) — so a
      // note on a selection commit is a SAVED SELECTION the log can find again.
      const stamped = stampCause(cause, 'annotate', as);
      const viewId = `${ANNOTATION_VIEW_PREFIX}${stamped.requestedBy}`; // single-sourced wire prefix (BR-1)
      const { record } = publication.commit({
        ...(agentCall !== undefined ? { agentCall } : {}),
        ...approvalOf(approved),
        id: this.nextId(),
        parent: this._cursor, // R8 branch-on-act: an annotation from a past cursor branches too
        ...(correlationId !== undefined ? { correlationId } : {}),
        viewId,
        actorMeta: { actor: stamped.requestedBy },
        kind: 'point',
        field: target.length > 0 ? target : ANNOTATION_FIELD,
        value: finding === undefined ? note : { chartFinding: finding },
        cause: stamped,
      });
      this.landed(record);

      return { ok: true, verb: 'annotate', intent, commit: record, annotated: { target, note } };
    });
  }

  private doNavigate(
    viewId: string,
    field: string | undefined,
    value: string | undefined,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    approved?: Approved,
  ): DispatchResult {
    // LY-1: the `layout:${scope}` synthetic identity LANDS a fold-carried
    // commit (see LAYOUT_SOURCE_META); every other navigate stays commit-free.
    if (viewId.startsWith(LAYOUT_VIEW_PREFIX)) {
      return this.doLayoutNote(viewId, field, value, cause, as, intent, correlationId, agentCall, approved);
    }
    if (!this.holdsView(viewId)) {
      return this.reject('navigate', intent, this.missingView('navigate', viewId), as);
    }
    // A declared-view navigate (pan/zoom) is the RP-1 contract: recorded as the
    // verb itself, deliberately NO commit — `field`/`value`, if sent, are ignored.
    this._currentView = viewId;
    return { ok: true, verb: 'navigate', intent, navigatedTo: viewId };
  }

  /**
   * A view's WINDOW (`./viewWindow.ts`): judge the ask (`./windowAsk.ts`) against
   * what the view shows now, lay it over the stored window, and land the result
   * as the view's layout note through {@link landLayoutNote} — the layout's own
   * landing, so the record, the fold and the branch rule are the layout's. It
   * filters nothing (the layout key is inert in the fold).
   */
  private async doWindow(
    viewId: string,
    ask: unknown,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    asOf?: string,
    approved?: Approved,
  ): Promise<DispatchResult> {
    const refuse = (detail: string, target: string): DispatchResult => this.reject('navigate', intent, this.gapLedger.file('guard-failed', 'navigate', detail, target), as);
    const readAt = this._cursor; // the position this act reads; its landing opens a publication only after the reads
    if (viewId.startsWith(LAYOUT_VIEW_PREFIX)) return refuse(`a window belongs to a declared view; "${viewId}" is a layout scope`, viewId);
    if (!this.holdsView(viewId)) return this.reject('navigate', intent, this.missingView('navigate', viewId), as);
    if (this.runtime.views.get(viewId) === undefined) return refuse(`a window belongs to a view, not to the layer "${viewId}"`, viewId);
    const cols = await this.effectiveColumnsOf(this.defaultTable);
    if ('rejected' in cols) return this.reject('navigate', intent, this.gapLedger.file('needs-backend-data', 'navigate', cols.rejected, viewId), as);
    const judged = judgeWindowAsk(ask, this.windowContextOf(viewId, this.runtime.encoding.facetsOf(this.defaultTable, cols)));
    if ('refusal' in judged) return refuse(judged.refusal, judged.target);
    // the position it read (and a named one) is judged again here, with nothing awaited before the commit, as doProbe judges it
    const moved = this.heldGuard('navigate', viewId, asOf, readAt, intent, as);
    if (moved !== null) return moved;
    // read the stored window only now, after the last await, so the merge is over the fold the commit lands on
    const stored = this.activeLayouts.get(windowScope(viewId))?.[WINDOW_FIELD];
    const before = encodeWindow((stored === undefined ? undefined : parseWindow(stored)) ?? {});
    const encoded = encodeWindow(mergeWindow((stored === undefined ? undefined : parseWindow(stored)) ?? {}, judged.set));
    // a reset of channels that hold no window changes nothing, so it lands nothing — the answer of a navigate without a window
    if (encoded === before && Object.values(judged.set).every((entry) => entry === null)) {
      if (approved !== undefined) return refuse(NO_COMMIT_TO_APPROVE('a reset of a window that is not set'), viewId);
      this._currentView = viewId;
      return { ok: true, verb: 'navigate', intent, navigatedTo: viewId };
    }
    if (encoded.length > LAYOUT_VALUE_MAX) return refuse(`this window is too long to record (more than ${LAYOUT_VALUE_MAX} characters with its column names)`, viewId);
    const landed = this.withPublication('navigate', (publication) => this.landLayoutNote(publication, windowLayoutId(viewId), windowScope(viewId), WINDOW_FIELD, encoded, cause, as, intent, correlationId, agentCall, approved));
    this._currentView = viewId;
    return { ...landed, navigatedTo: viewId };
  }

  /** What the window judge is told about a view (`./windowAsk.ts`): its kind, whether it is layered, what it shows, and its columns' types. */
  private windowContextOf(viewId: string, facets: readonly ColumnFacet[]): WindowContext {
    const view = this.runtime.views.get(viewId);
    return {
      viewId,
      ...(view?.encoding !== undefined ? { chartKind: view.encoding.chartKind } : {}),
      ...(view?.layers !== undefined ? { layered: true } : {}),
      bindings: this.windowBindings(viewId, facets),
      typeOf: (field) => facets.find((f) => f.field === field)?.type,
    };
  }

  /** What a view shows on each channel now — the bindings a window is judged and served against. */
  private windowBindings(viewId: string, facets: readonly ColumnFacet[]): Readonly<Record<string, string>> {
    return this.runtime.views.get(viewId)?.encoding !== undefined ? this.effectiveEncodings(facets).get(viewId)!.bindings : this.viewEncodings(viewId);
  }

  /**
   * A view's SORT (`./viewSort.ts`): judge the ask (`./sortAsk.ts`) against the
   * view's table, and land the whole order as the view's layout note through
   * {@link landLayoutNote}, as {@link doWindow} lands a window — the layout's
   * own landing, so the record, the fold, undo and the branch rule are the
   * layout's. It filters nothing.
   */
  private async doSort(
    viewId: string,
    ask: unknown,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    asOf?: string,
    approved?: Approved,
  ): Promise<DispatchResult> {
    const refuse = (detail: string, target: string): DispatchResult => this.reject('navigate', intent, this.gapLedger.file('guard-failed', 'navigate', detail, target), as);
    const readAt = this._cursor; // the position this act reads; its landing opens a publication only after the reads
    if (viewId.startsWith(LAYOUT_VIEW_PREFIX)) return refuse(`a sort belongs to a declared view; "${viewId}" is a layout scope`, viewId);
    if (!this.holdsView(viewId)) return this.reject('navigate', intent, this.missingView('navigate', viewId), as);
    if (this.runtime.views.get(viewId) === undefined) return refuse(`a sort belongs to a view, not to the layer "${viewId}"`, viewId);
    const cols = await this.effectiveColumnsOf(this.defaultTable);
    if ('rejected' in cols) return this.reject('navigate', intent, this.gapLedger.file('needs-backend-data', 'navigate', cols.rejected, viewId), as);
    const judged = judgeSortAsk(ask, this.sortContextOf(viewId, this.runtime.encoding.facetsOf(this.defaultTable, cols)));
    if ('refusal' in judged) return refuse(judged.refusal, judged.target);
    // the position it read (and a named one) is judged again here, with nothing awaited before the commit
    const moved = this.heldGuard('navigate', viewId, asOf, readAt, intent, as);
    if (moved !== null) return moved;
    // read the stored sort only now, after the last await, so a clear is judged against the fold the commit lands on
    const stored = this.activeLayouts.get(sortScope(viewId))?.[SORT_FIELD];
    const encoded = encodeSort(judged.sort);
    // the order the view already has (a clear of no sort, or an undo or bring-over of the sort in force) changes
    // nothing, so it lands nothing — the answer of a navigate without a sort
    if (stored === encoded || (judged.sort.length === 0 && stored === undefined)) {
      if (approved !== undefined) return refuse(NO_COMMIT_TO_APPROVE(judged.sort.length === 0 ? 'clearing a sort that is not set' : 'a sort the view already has'), viewId);
      this._currentView = viewId;
      return { ok: true, verb: 'navigate', intent, navigatedTo: viewId };
    }
    if (encoded.length > LAYOUT_VALUE_MAX) return refuse(`this sort is too long to record (more than ${LAYOUT_VALUE_MAX} characters with its column names)`, viewId);
    const landed = this.withPublication('navigate', (publication) => this.landLayoutNote(publication, sortLayoutId(viewId), sortScope(viewId), SORT_FIELD, encoded, cause, as, intent, correlationId, agentCall, approved));
    this._currentView = viewId;
    return { ...landed, navigatedTo: viewId };
  }

  /**
   * The layout fold as `overview().layouts` serves it: every scope and prop,
   * cloned, except what a view serves typed — a window scope, and a sort
   * scope's `sort` prop (`views[].window`, `views[].sort`). Any other prop
   * under a sort scope (an older log's free-form note) is served as it always
   * was; a sort scope left with no other prop is not listed.
   */
  private layoutsServed(): Record<string, Record<string, string>> {
    const served: Record<string, Record<string, string>> = {};
    for (const [scope, props] of this.activeLayouts.entries()) {
      if (scope.startsWith(windowScope(''))) continue;
      const kept = Object.entries(props).filter(([prop]) => !(scope.startsWith(sortScope('')) && prop === SORT_FIELD));
      if (kept.length > 0) served[scope] = Object.fromEntries(kept);
    }
    return served;
  }

  /** What the sort judge is told about a view (`./sortAsk.ts`): whether it is layered, the chart kind it declares, and its table's columns' types. */
  private sortContextOf(viewId: string, facets: readonly ColumnFacet[]): SortContext {
    const view = this.runtime.views.get(viewId);
    return {
      viewId,
      ...(view?.layers !== undefined ? { layered: true } : {}),
      ...(view?.encoding !== undefined ? { chartKind: view.encoding.chartKind } : {}),
      typeOf: (field) => facets.find((f) => f.field === field)?.type,
    };
  }

  /**
   * LY-1 — land ONE cause-tagged layout commit under `layout:${scope}`.
   * `field` = the arrangement prop (`preset`/`order`/`focus`), `value` = its
   * plain-string value; both are INERT display state (R12 — recorded, folded,
   * never dispatched on). Parent is the CURSOR, so setting a layout from a
   * past cursor branches (R8 branch-on-act) and each path keeps its OWN
   * arrangement. Non-filtering by construction: the commit's key is inert in
   * `src/branches/fold.keyOf`, and `rebuildFold` routes it into
   * `activeLayouts`, never `activeFilters`.
   */
  private doLayoutNote(
    viewId: string,
    field: string | undefined,
    value: string | undefined,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    approved?: Approved,
  ): DispatchResult {
    return this.withPublication('navigate', (publication) => {
      const scope = viewId.slice(LAYOUT_VIEW_PREFIX.length);
      if (scope.length === 0) {
        return this.reject('navigate', intent, this.gapLedger.file('guard-failed', 'navigate', 'a layout navigate needs a scope — use "layout:dashboard", not bare "layout:"', viewId), as);
      }
      // the window scope is reserved: a window has ONE door and ONE judge (`doWindow`, `./windowAsk.ts`)
      if (scope.startsWith(windowScope(''))) {
        const named = scope.slice(windowScope('').length);
        return this.reject('navigate', intent, this.gapLedger.file('guard-failed', 'navigate', `the "${windowScope('')}" layout scope is reserved for a view's window: set it with navigate on the view ("${named}") with window: { x?, y? }`, viewId), as);
      }
      // a sort scope's `sort` prop is reserved: a sort has ONE door and ONE judge (`doSort`, `./sortAsk.ts`).
      // Any other prop under the scope is the plain layout note it always was (an older log may hold one)
      if (scope.startsWith(sortScope('')) && field === SORT_FIELD) {
        const named = scope.slice(sortScope('').length);
        return this.reject('navigate', intent, this.gapLedger.file('guard-failed', 'navigate', `the "${SORT_FIELD}" prop of a "${sortScope('')}" layout scope is reserved for a view's sort: set it with navigate on the view ("${named}") with sort: [{ field, dir }]`, viewId), as);
      }
      if (typeof field !== 'string' || field.trim().length === 0) {
        return this.reject('navigate', intent, this.gapLedger.file('guard-failed', 'navigate', `a layout navigate on "${viewId}" needs a field naming the arrangement prop (e.g. preset / order / focus)`, viewId), as);
      }
      if (typeof value !== 'string') {
        return this.reject('navigate', intent, this.gapLedger.file('guard-failed', 'navigate', `a layout navigate on "${viewId}" needs a plain-string value for "${field}"`, field), as);
      }
      if (value.length > LAYOUT_VALUE_MAX) {
        return this.reject('navigate', intent, this.gapLedger.file('guard-failed', 'navigate', `layout value too long (max ${LAYOUT_VALUE_MAX} chars)`, field), as);
      }
      return this.landLayoutNote(publication, viewId, scope, field, value, cause, as, intent, correlationId, agentCall, approved);
    });
  }

  /** Land one judged layout note and fold it live — the half of {@link doLayoutNote} after its guards, shared with {@link doWindow}. */
  private landLayoutNote(
    publication: PublicationScope,
    viewId: string,
    scope: string,
    field: string,
    value: string,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    correlationId: string | undefined,
    agentCall?: AgentCallIdentity,
    approved?: Approved,
  ): Extract<DispatchResult, { ok: true }> {
    const stamped = stampCause(cause, 'navigate', as);
    const { record } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: this.nextId(),
      parent: this._cursor, // R8 branch-on-act: a layout set from a past cursor branches too
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId,
      actorMeta: LAYOUT_SOURCE_META, // constant per source — WHO acted lives in the cause
      kind: 'point',
      field,
      value,
      cause: stamped,
    });
    this.landed(record);
    const current = this.activeLayouts.get(scope) ?? {};
    this.activeLayouts.set(scope, Object.freeze({ ...current, [field]: value }));
    this.noteFoldCommits(this.activeLayoutCommits, scope, [field], record.id); // R4

    return { ok: true, verb: 'navigate', intent, navigatedTo: viewId, commit: record };
  }

  private async doAnalyze(
    action: Extract<DispatchAction, { verb: 'analyze' }>,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
    agentCall?: AgentCallIdentity,
    approved?: Approved,
  ): Promise<DispatchResult> {
    const { analysisId, input, def, table, cause, correlationId } = action;
    // a library door's vouch that it fixed this act's rows: membership of THIS object, spent here (`./names/hostDoor.ts`)
    const rowsFixedByHostDoor = takeVouch(action);
    // An act may bring its own declaration — `declareAnalysis(id, def)` as a
    // dispatch, which is what lets a person add a formula column from a screen.
    // Building it is the FIRST thing, and it is built ONCE: a record that cannot
    // be built reads as a sentence and touches nothing, and the module built
    // here is the one the act runs (`declareWith`) — registered at once for an
    // act no agent made, as it always was, and private to an agent's act until
    // its commit.
    let built: RegisteredAnalysis | undefined;
    if (def !== undefined) {
      try {
        built = registerAnalysisSlot(analysisId, def, this.builtinContext());
      } catch (error) {
        return this.reject('analyze', intent, this.gapLedger.file('guard-failed', 'analyze', `analysis "${analysisId}" could not be declared: ${messageOf(error)}`, analysisId), as);
      }
    }
    if (!this.hasAnalysis(analysisId) && built === undefined) {
      return this.reject('analyze', intent, this.gapLedger.file('needs-analysis-kind', 'analyze', `no declared analysis "${analysisId}"`, analysisId), as);
    }
    const analysis = await this.declareWith(analysisId, {
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...(input !== undefined ? { input } : {}),
      ...(def !== undefined ? { def } : {}),
      ...(table !== undefined ? { table } : {}),
      cause,
      ...(as !== undefined ? { as } : {}),
      ...(correlationId !== undefined ? { correlationId } : {}),
    }, built, rowsFixedByHostDoor, approved);
    // An act that landed NO commit and filed a gap did not happen, and a
    // dispatch that answered `ok` for it would tell the caller the opposite of
    // the truth — the one thing law 1 is about. The gap is already on the
    // ledger; this carries its sentence back out of the door the caller used.
    if (analysis.commit === undefined && analysis.gap !== undefined) {
      return this.reject('analyze', intent, analysis.gap, as);
    }
    return { ok: true, verb: 'analyze', intent, analysis };
  }

  private doFork(fromCommitId: string, intent: DispatchResult['intent'], as?: Actor): DispatchResult {
    const exists = this.log.records.some((r) => r.id === fromCommitId);
    if (!exists) {
      return this.reject('fork', intent, this.gapLedger.file('guard-failed', 'fork', `no commit "${fromCommitId}" to fork from`, fromCommitId), as);
    }
    // R8 (DEMO-2 fix): `fork` is an EXPLICIT branch-at-cursor. It moves the
    // read-only CURSOR to the fork point and rebuilds the fold there; the active
    // branch HEAD (the old tip) is left INTACT so the old lineage stays a live,
    // replayable branch. The next dispatch/declareAnalysis parents from the
    // cursor and lands a real sibling (append-only; no history rewritten).
    //
    // Before this fix `doFork` mutated `this._head = fromCommitId` directly (the
    // packet's quoted DEMO-2 flag: "fork only moves the head pointer"): that
    // conflated cursor and head (losing the old tip pointer) AND never rebuilt
    // the resolved selection at the fork point, so `overview()` still reported
    // the pre-fork selection. `fork` and `seek` now share `seekTo` (act-from-past
    // is the IMPLICIT fork; `fork` is the explicit one).
    side(this, as, { kind: 'fork', to: fromCommitId });
    this.seekTo(fromCommitId);
    this.refs.detach(fromCommitId); // BR-1: an explicit fork detaches HEAD too — the sibling act will auto-name its ref
    return { ok: true, verb: 'fork', intent };
  }

  private doBookmark(
    label: string,
    cause: Cause,
    as: Actor | undefined,
    intent: DispatchResult['intent'],
  ): DispatchResult {
    // R12: the label is validated as inert data — a non-empty, length-capped
    // string, stored VERBATIM and never parsed or dispatched on.
    if (typeof label !== 'string' || label.trim().length === 0) {
      return this.reject('bookmark', intent, this.gapLedger.file('guard-failed', 'bookmark', 'bookmark label must be a non-empty string', ''), as);
    }
    if (label.length > 200) {
      return this.reject('bookmark', intent, this.gapLedger.file('guard-failed', 'bookmark', 'bookmark label too long (max 200 chars)', label.slice(0, 40)), as);
    }
    // A bookmark is a NAME ON THE MOMENT the cursor stands on. It lands NO
    // commit and starts no branch (before this it landed a `bookmark:` commit,
    // which put a step on the rail and forked the path when named from the
    // past). The cause still says who named it.
    const stamped = stampCause(cause, 'bookmark', as);
    const made = this.bookmark(label, undefined, stamped.requestedBy);
    if (!made.ok) return this.reject('bookmark', intent, this.gapLedger.file('guard-failed', 'bookmark', made.rejected, label.slice(0, 40)), as);
    const bookmark = this.bookmarkViews().find((c) => c.id === made.bookmark.id) as BookmarkView;
    return { ok: true, verb: 'bookmark', intent, bookmark };
  }

  // ── declareAnalysis (the L3 flags' landing spot) ─────────────────────────────

  /**
   * What THIS dashboard knows and a builtin record does not say: its relations,
   * and each table's declared absence vocabulary.
   *
   * One reader for both registration doors — the walk's and the replay's — so a
   * replayed act is built against the same dashboard the live one was. It rides
   * BESIDE the record rather than into it because both facts are the def's to
   * declare: a log that carried them could replay a join this dashboard never
   * permitted, or read a silence it never declared.
   */
  private builtinContext(): BuiltinAnalysisContext {
    return { relations: this.runtime.relations, absence: absenceByTable(this.runtime.def.data), keys: keysByTable(this.runtime.def.data) };
  }

  /**
   * The code a refusal about one analysis carries.
   *
   * Two questions, and an analysis may answer them in its own taxonomy
   * (`AnalysisDef.refusalTaxonomy`): `invalid` is "what you declared is not a
   * column", `source` is "the rows it would read could not be read". A declared
   * column answers in the derive codes so an agent can tell a tree it can
   * repair from a source it cannot reach; everything else answers in the
   * general two, exactly as it always has.
   */
  /**
   * The WORLD the name rule reads (`./names/decide.ts`), assembled when it is
   * asked: the analyses in force and who declared each, and the names held —
   * landed at the cursor (a derived column or table resolves only along the
   * cursor's branch path, whose commits are all in the log), with the names
   * committed acts are still writing (`./names/ledger.ts`).
   */
  private nameWorld(): NameWorld {
    const landedBy = (commitId: string): string => recordById(this.log, commitId)!.viewId.slice(ANALYSIS_VIEW_PREFIX.length);
    const world: NameWorld = {
      declarations: () => this.analysisIds().map((id) => ({ id, record: this.analysis(id)!.record, declarer: world.declarerOf(id) })),
      declarerOf: (id) => this.analysisDeclaredBy(id),
      held: (kind, table) => {
        const landed = new Map<string, string>();
        if (kind === 'column') for (const [name, entry] of this.derivedAt(table)) landed.set(name, landedBy(entry.commitId));
        else for (const tables of [this.derivedTablesAt(), this.filledTablesAt()]) for (const [name, entry] of tables) landed.set(name, landedBy(entry.commitId));
        return this.names.held(kind, table, landed);
      },
    };
    return world;
  }

  private gapCodeFor(analysisId: string, when: 'invalid' | 'source', analysis: RegisteredAnalysis | undefined = this.analysis(analysisId)): GapCode {
    const derived = analysis?.def.refusalTaxonomy === 'derive';
    if (when === 'invalid') return derived ? 'derive-invalid' : 'guard-failed';
    return derived ? 'derive-source-refused' : 'needs-backend-data';
  }

  registerAnalysis(id: string, slot: AnalysisSlot): void {
    this.localAnalyses.set(id, registerAnalysisSlot(id, slot, this.builtinContext()));
    // until an act's commit lands for it, the declaration in force is nobody's act
    this.localDeclaredBy.set(id, null);
  }

  /** Is the declaration in force under `id` one an act brought and has not landed (no commit, and not the host's own)? */
  private declaredByUnlandedAct(id: string): boolean {
    return this.localDeclaredBy.get(id) === null && this.broughtBy.get(id)?.module === this.localAnalyses.get(id);
  }

  /**
   * Is a commit landing now, of an act that ran `ran`, the first LANDED act that declares the record in force?
   * Yes when that record is one an act brought and has not landed, and the commit carries that very record —
   * a plain run of it or the same record brought again, by anyone. A replay never sees the unlanded act, so it
   * reads this commit back as the declarer; live answers the same. A commit carrying another record does not.
   */
  private firstLandedDeclarer(id: string, ran: RegisteredAnalysis | undefined): boolean {
    return ran !== undefined && this.declaredByUnlandedAct(id) && this.sameDeclaration(id, ran);
  }

  analysisDeclaredBy(id: string): AnalysisDeclarer | undefined {
    if (this.localAnalyses.has(id)) {
      const commitId = this.localDeclaredBy.get(id);
      const record = commitId == null ? undefined : recordById(this.log, commitId);
      if (record !== undefined) return { by: 'act', commitId: record.id, actor: record.cause.requestedBy };
      const brought = this.broughtBy.get(id);
      return brought !== undefined && brought.module === this.localAnalyses.get(id) ? { by: 'unlanded', actor: brought.actor, ended: brought.ended } : { by: 'host' };
    }
    return this.runtime.analyses.has(id) ? { by: 'definition' } : undefined;
  }

  hasAnalysis(id: string): boolean {
    return this.localAnalyses.has(id) || this.runtime.analyses.has(id);
  }

  analysisIds(): string[] {
    return [...new Set([...this.runtime.analyses.keys(), ...this.localAnalyses.keys()])];
  }

  private analysis(id: string): RegisteredAnalysis | undefined {
    return this.localAnalyses.get(id) ?? this.runtime.analyses.get(id);
  }

  /**
   * THE ONE OWNER of the derived-column write: judge which names this table's
   * MAP already holds, then land one slot per column under the act that made
   * it. R11 — a columns-channel output re-enters the data space as ordinary,
   * filterable columns.
   *
   * Two callers, one rule. `declareAnalysis` performs an act for the first
   * time; `replay` re-performs one the log already records (the log carries
   * that an analysis ran, never the values it wrote — see `../data/README.md`).
   * They differ only in the `op` a gap carries, which is why the rule lives
   * here rather than twice: a second copy would agree until the day the judge
   * changed, and then a replayed dashboard would be governed by the older one.
   *
   * `commitId` is the act, and it is the whole point: the slot is
   * `<name>@<commitId>`, so two branches computing `risk` are two arrays and a
   * replay — which keeps every id — rebuilds each into the slot it had.
   */
  private async writeColumns(
    analysisId: string,
    out: ColumnsOutput,
    snapshot: RuntimeSnapshot | undefined,
    commitId: string,
    op: 'declareAnalysis' | 'replay',
    analysis: RegisteredAnalysis | undefined = this.analysis(analysisId),
    takenAsAgent = false,
    placing?: Placing,
  ): Promise<{ materialized: string[]; slots: ReadonlyMap<string, string>; gap?: GapRow }> {
    const materialized: string[] = [];
    const slots = new Map<string, string>();
    let gap: GapRow | undefined;
    const provider = this.providerOf(out.table);
    // JUDGE FIRST (src/session/README.md): which names on this table are the
    // MAP's — declared source data — decides, before a single value moves,
    // which of this analysis's columns are allowed to land at all. A store
    // column the derived registry does not know is declared.
    const declared = await this.declaredColumnsOf(out.table);
    if (!provider) {
      // a source refusal in the analysis's own taxonomy: no view is involved, and a declared column's
      // agent must be able to tell a source it cannot reach from a tree it can repair
      gap = this.gapLedger.file(this.gapCodeFor(analysisId, 'source', analysis), op, `no provider for table "${out.table}"`, out.table);
    } else if (!canNameSlot(commitId)) {
      // an id a replayed log brought in, carrying the slot grammar's own reserved marker: two
      // acts could not be told apart in the store, so nothing is written (`../data/derivedColumns.ts`)
      gap = this.gapLedger.file('guard-failed', op, `analysis "${analysisId}" ran at commit "${commitId}", whose id cannot name a column slot — its columns were not written`, out.table);
    } else if ('rejected' in declared) {
      // the engine could not say which columns are the map's, so nothing may
      // be written over them — refusing is the only honest direction
      gap = this.gapLedger.file(this.gapCodeFor(analysisId, 'source', analysis), op, `analysis "${analysisId}" produced columns, but table "${out.table}" could not say which columns are its own: ${declared.rejected}`, out.table);
    } else {
      // What the def says about the columns of the table being landed on — the OTHER speaker, read
      // once for the whole output. Undefined for a table with no `columns` map, and for a derived
      // table (there is no def entry to contradict).
      const defColumns = this.runtime.def.data[out.table]?.columns;
      for (const name of Object.keys(out.columns)) {
        // THE ACT'S OWN DECLARATION, judged before a value moves — the vocabulary it used, and
        // whether the def also claims this column. One owner per column and the act owns the one
        // it lands (`../encoding/facets.ts` · `meaningOf`), so two speakers is refused exactly as
        // the collision below is: named, filed, and this column alone does not land.
        const problems = landedColumnProblems(out.columns[name], `analysis "${analysisId}" lands column "${name}" on table "${out.table}"`, name, defColumns === undefined ? undefined : (cellOf(defColumns, name) as (typeof defColumns)[string] | undefined));
        if (problems.length > 0) {
          gap = this.gapLedger.file(this.gapCodeFor(analysisId, 'invalid', analysis), op, problems.join(' '), name);
          continue;
        }
        const values = snapshot?.sharedState[name];
        if (!Array.isArray(values)) {
          gap = this.gapLedger.file('guard-failed', op, `analysis "${analysisId}" produced no values for column "${name}"`, name);
          continue;
        }
        // A DERIVED column may never take a DECLARED column's name. Source
        // data is the map: it is not the trace's to edit, and overwriting it
        // would destroy real values for every branch and every session on this
        // dashboard, with no commit recording the destruction. A refusal, not
        // a merge — and judged here, before anything is written.
        const slot = derivedColumnName(name, commitId);
        // THE SOURCE LAW, decided by the name rule's one function (`./names/decide.ts` · `judgeSource`)
        const collision = declared.has(name) ? name : declared.has(slot) ? slot : undefined;
        const sourceRefused = judgeSource(analysisId, { kind: 'column', name, table: out.table }, collision, declared, takenAsAgent);
        if (sourceRefused !== undefined) {
          gap = this.gapLedger.file(this.gapCodeFor(analysisId, 'invalid', analysis), op, sourceRefused, name);
          continue;
        }
        // OUTBOUND, and after the declaring commit already landed: writing a
        // column back into the data space reaches a provider (a wasm engine,
        // an HTTP backend), which may reject — handled below — or THROW. A
        // throw used to escape `declareAnalysis` entirely, leaving the commit
        // on the trace, the head moved, the FDR alpha spent, and the caller
        // holding an exception for an analysis that had really happened. It
        // is a typed gap now, and the run's other columns still get their
        // turn: the answer says exactly which column did not land.
        let landed: Awaited<ReturnType<typeof provider.materializeColumn>>;
        try {
          // run over ANOTHER table: each value goes to the row with its key, never to the row at its position (`./rowPlacement.ts`)
          landed = await provider.materializeColumn(this.physicalTableOf(out.table), slot, placing === undefined ? values : placing.place(values));
        } catch (error) {
          gap = this.gapLedger.file('effect-failed', op, `analysis "${analysisId}" ran, but writing column "${name}" back into table "${out.table}" threw: ${messageOf(error)}`, name);
          continue;
        }
        if (isRejection(landed)) {
          const code = landed.reason === 'not-implemented' || landed.reason === 'no-backend-connection' ? 'needs-backend-data' : 'guard-failed';
          /* v8 ignore next -- every provider's materializeColumn() rejection (memory/wasm/server, src/data/*Provider.ts) always supplies a `detail`; the `landed.reason` fallback is unreachable via the public API */
          gap = this.gapLedger.file(code, op, landed.detail ?? landed.reason, name);
        } else {
          // The slot is the act's; the NAME is what everything else speaks. Registered against the
          // table SLOT the values went into, never the logical name: a later act that re-cuts that
          // name is a different table, and this column is not one of its columns.
          // …and WHAT THE ACT SAID IT WAS, beside the act that said it. Absent when the act said
          // nothing beyond its type, so a registry row for every act written before an act could
          // speak is byte-for-byte the row it always was (`../data/derivedColumns.ts`).
          const landed = landedMeaning(out.columns[name]!);
          this.runtime.derived.record({ table: this.physicalTableOf(out.table), name, physical: slot, commitId, ...(landed !== undefined ? { landed } : {}) });
          slots.set(name, slot);
          materialized.push(name);
        }
      }
    }
    return { materialized, slots, ...(gap ? { gap } : {}) };
  }

  /**
   * THE ONE OWNER of the derived-table write: judge the name the act would
   * take, then land its rows in a slot of their own under the act that cut
   * them. The twin of {@link writeColumns}, one level out — and its two callers
   * are the same two, for the same reason: `declareAnalysis` performs the act,
   * `replay` re-performs one the log already records, and a second copy of this
   * rule would agree until the day the judge changed.
   *
   * What the ACT mints, nobody types: the physical slot from the commit id, the
   * KEY from the one group column, and from the key the relation back to the
   * parent (`../data/derivedTables.ts`). A record that could name its own
   * relation could name one nobody declared.
   *
   * The rows are never written to the log. They live in the provider this mints
   * and are recomputed on replay from the record — which is the whole reason
   * the parent's data version rides along: a table cut from bytes that have
   * since moved is dropped, not re-cut against rows it never saw
   * (`../def/buildDashboard.ts`, the refresh).
   */
  private writeTable(
    analysisId: string,
    out: TableOutput,
    decl: AggregateDecl,
    parent: string,
    commitId: string,
    op: 'declareAnalysis' | 'replay',
    analysis: RegisteredAnalysis | undefined = this.analysis(analysisId),
    takenAsAgent = false,
  ): GapRow | undefined {
    // A DERIVED table may never take a DECLARED table's name — the law
    // `writeColumns` keeps for a column, said one level out. Both lists are
    // asked: `tables` is what resolved a provider, `data` is what the def
    // declared, and a name in either is the map's.
    const declaredTables = [...new Set([...this.runtime.tables, ...Object.keys(this.runtime.def.data)])];
    const exact = this.runtime.tables.includes(out.name) || Object.prototype.hasOwnProperty.call(this.runtime.def.data, out.name) ? out.name : undefined;
    const sourceRefused = judgeSource(analysisId, { kind: 'table', name: out.name, table: out.name }, exact, declaredTables, takenAsAgent);
    if (sourceRefused !== undefined) return this.gapLedger.file(this.gapCodeFor(analysisId, 'invalid', analysis), op, sourceRefused, out.name);
    if (!canNameSlot(commitId)) {
      // the slot grammar's own reserved marker, arriving on a replayed id: two acts'
      // tables could not be told apart in the providers map, so nothing is landed
      return this.gapLedger.file('guard-failed', op, `analysis "${analysisId}" ran at commit "${commitId}", whose id cannot name a table slot — its rows were not landed`, out.name);
    }
    const version = this.dataVersionOf(parent);
    this.runtime.landDerivedTable(
      mintDerivedTable({
        name: out.name,
        commitId,
        of: parent,
        groupBy: decl.groupBy,
        measures: decl.measures,
        ...(decl.where === undefined ? {} : { where: decl.where }),
        ...(version === undefined ? {} : { dataVersion: version }),
      }),
      out.rows,
    );
    return undefined;
  }

  /**
   * THE OTHER OWNER of a table write: land an act's rows in the DECLARED table
   * the def says this act fills (`../def/actFilled.ts`). The twin of
   * {@link writeTable}, and its two callers are the same two, for the same
   * reason — `declareAnalysis` performs the act, `replay` re-performs one the
   * log records.
   *
   * What it does NOT do is the whole difference between the two doors. Nothing
   * is minted: no slot name from a grouping, no key, no relation. The key and
   * the relations are in the def, judged there, and this door could not name
   * one if it wanted to.
   *
   * Three things it does do:
   *
   *  1. the SLOT, from the commit that filled it, so two branches' fills are
   *     two sets of rows (`../data/filledTables.ts`) — refused, as the derived
   *     door refuses it, for a replayed id that carries the reserved marker;
   *  2. the ARRIVED COLUMNS against the declaration, through the guard that
   *     already answers this question for a carrier
   *     (`../def/declaredTable.ts` · `notTheDeclaredTable`): zero overlap is
   *     not this table, and the rows are not landed;
   *  3. the PARENT'S DATA VERSION on the record, for the aggregate's reason —
   *     a table computed from bytes that have since moved is dropped, not
   *     served under today's name (`../def/buildDashboard.ts`, the refresh).
   *
   * The answer's own `name` is IGNORED, deliberately: the def says which table
   * this act fills, and nothing about this table is inferred from what arrives.
   * That is also what lets an analysis written for nobody in particular fill a
   * table it has never heard of.
   */
  private writeFilledTable(analysisId: string, out: TableOutput, name: string, parent: string, commitId: string, op: 'declareAnalysis' | 'replay', analysis: RegisteredAnalysis | undefined = this.analysis(analysisId)): GapRow | undefined {
    if (!canNameSlot(commitId)) {
      return this.gapLedger.file('guard-failed', op, `analysis "${analysisId}" ran at commit "${commitId}", whose id cannot name a table slot — its rows were not landed`, name);
    }
    const notThisTable = notTheDeclaredTable(name, this.runtime.def.data[name]!, out.rows);
    if (notThisTable !== undefined) {
      return this.gapLedger.file(this.gapCodeFor(analysisId, 'invalid', analysis), op, `data["${name}"]: ${notThisTable}`, name);
    }
    const version = this.dataVersionOf(parent);
    this.runtime.landFilledTable(mintFilledTable({ name, analysisId, commitId, of: parent, ...(version === undefined ? {} : { dataVersion: version }) }), out.rows);
    return undefined;
  }

  /**
   * The aggregate declaration an analysis carries, or nothing.
   *
   * WHY a table output lands only with one: the slot, the key, the relation and
   * the replay all come from the RECORD — the group columns and the measures
   * are what a derived table IS. An analysis whose table nobody can write down
   * has no act to belong to, so its rows stay in its own answer, exactly where
   * they have always been.
   */
  private aggregateOf(analysis: RegisteredAnalysis): AggregateDecl | undefined {
    return analysis.record?.builtin === 'aggregate' ? analysis.record : undefined;
  }

  /**
   * Index one act's landed columns for `why({kind:'column'})`.
   *
   * Keyed by the SLOT, not the name: two branches computing `risk` are two
   * acts, and each must answer `why` with its own. The kernel key stays the
   * logical NAME — that is the key the analysis kernel wrote into committed
   * state. The twin of {@link noteAnalysisProvenance}, for the columns channel.
   */
  private noteColumnProvenance(slots: ReadonlyMap<string, string>, prov: WhyProvenance): void {
    for (const [name, slot] of slots) {
      this.whyByColumn.set(slot, { ...prov, kernelKey: name });
      const made = this.whyColumnSlots.get(name);
      if (made) made.push(slot);
      else this.whyColumnSlots.set(name, [slot]);
    }
  }

  async declareAnalysis(id: string, opts: DeclareAnalysisOptions = {}): Promise<AnalysisCommit> {
    return this.declareWith(id, opts, undefined, false);
  }

  /**
   * `declareAnalysis`, with the module `dispatch` already built from the act's
   * `def` (`built`), so a declaration that came through `dispatch` is built
   * once, and whether a library door vouched that it fixed the act's rows
   * (`./names/hostDoor.ts` — never a caller's option).
   */
  private declareWith(id: string, opts: DeclareAnalysisOptions, built: RegisteredAnalysis | undefined, rowsFixedByHostDoor: boolean, approved?: Approved): Promise<AnalysisCommit> {
    return this.withPublication('declareAnalysis', async (publication): Promise<AnalysisCommit> => {
      const identity = parseAgentCall(opts.agentCall, { optional: true });
      if (!identity.ok) {
        const slotKind = opts.def !== null && typeof opts.def === 'object' && 'kind' in opts.def ? opts.def.kind : undefined;
        const kind = this.analysis(id)?.kind ?? (slotKind === 'test' || slotKind === 'transform' ? slotKind : 'unknown');
        return { analysisId: id, kind, result: { ok: false, reason: 'guard-failed', detail: identity.detail }, gap: this.gapLedger.file('guard-failed', 'declareAnalysis', identity.detail, id) };
      }
      const agentCall = identity.identity;
      // THE ACTOR DECIDES THE PATH. An act no agent made is performed exactly as
      // it always was; an agent's act is judged by the name rule (`./names/`)
      return this.isAgentAct(opts)
        ? this.agentAct(id, opts, agentCall, approved, publication, built, rowsFixedByHostDoor)
        : this.otherAct(id, opts, agentCall, approved, publication, built);
    });
  }

  /**
   * Is this act an agent's? Its actor exactly as its commit will name it. A
   * cause the library cannot read is judged by the actor it claims: an agent's
   * act then throws in its own words before anything is done
   * (`agentAct`), and any other act throws where it always did.
   */
  private isAgentAct(opts: DeclareAnalysisOptions): boolean {
    return (this.actorOf(opts) ?? opts.as ?? (opts.cause as { readonly requestedBy?: unknown } | undefined)?.requestedBy) === 'agent';
  }

  /** The act's actor as its commit will name it, or `undefined` for a cause the library cannot read (the act throws where it always did). */
  private actorOf(opts: DeclareAnalysisOptions): Actor | undefined {
    try {
      return stampCause(opts.cause ?? { requestedBy: opts.as ?? this.defaultActor, computedBy: 'system' }, 'analyze', opts.as).requestedBy;
    } catch {
      return undefined;
    }
  }

  /** How a declaring act stands to the declaration in force under its id: a new one, the same record again, or an agent's record a non-agent act adopts. */
  private declaringHow(id: string, module: RegisteredAnalysis, agent: boolean): Declaring {
    if (!this.sameDeclaration(id, module)) return 'new';
    return !agent && isAgentDeclarer(this.analysisDeclaredBy(id)) ? 'adopts' : 'same';
  }

  /**
   * AN ACT NO AGENT MADE — performed as the build before the name rule
   * performed it. A declaration it brings is registered at once, before the
   * act runs, where every other act can see it, and stays registered however
   * the act ends; no id and no name is held for it, and the name rule never
   * refuses it. What the session adds is bookkeeping only: who declared what
   * is in force (the act's commit, once it lands, if its declaration is still
   * the one in force), and on its commit, `adopts` and `supersedes` when an
   * agent's analysis is involved — absent otherwise.
   */
  private otherAct(id: string, opts: DeclareAnalysisOptions, agentCall: AgentCallIdentity | undefined, approved: Approved | undefined, publication: PublicationScope, built: RegisteredAnalysis | undefined): Promise<AnalysisCommit> {
    let how: Declaring | 'run' = 'run';
    let module: RegisteredAnalysis | undefined;
    if (opts.def) {
      module = built ?? registerAnalysisSlot(id, opts.def, this.builtinContext());
      how = this.declaringHow(id, module, false);
      // the same record again changes nothing; a new one is nobody's act until its commit lands; an adopted one stays its agent's until then
      if (how !== 'same') this.localAnalyses.set(id, module);
      if (how === 'new') {
        this.localDeclaredBy.set(id, null);
        const actor = this.actorOf(opts);
        if (actor !== undefined) this.broughtBy.set(id, { module, actor, ended: false });
      }
    }
    const analysis = module ?? this.analysis(id);
    const declaration = this.declarationOf(id, analysis, opts, false);
    return this.performAnalysis(id, opts, agentCall, approved, publication, analysis, {
      agent: false,
      admit: (lands) => {
        const decided = decideTaking(this.nameWorld(), declaration(how === 'new' || how === 'adopts' ? 'this act' : undefined), lands);
        const supersedes = (decided as { readonly supersedes: readonly SupersededName[] }).supersedes;
        // it adopts only if its declaration is still the one in force when its commit lands
        return { supersedes, adopts: how === 'adopts' && this.localAnalyses.get(id) === module };
      },
      confirm: (commitId) => {
        if (how !== 'run' && how !== 'same' && this.localAnalyses.get(id) === module) this.localDeclaredBy.set(id, commitId);
        else if (this.firstLandedDeclarer(id, analysis)) this.localDeclaredBy.set(id, commitId);
      },
      ended: () => {
        const brought = this.broughtBy.get(id);
        if (module !== undefined && brought?.module === module) brought.ended = true;
      },
    });
  }

  /**
   * AN AGENT'S ACT — it yields. A declaration it brings is PRIVATE to the act
   * until its commit: the act runs the module it was handed, and nothing is
   * registered where another act could see it. It is judged before it runs
   * (`decideTaking`: the id, the rows it chose, the names its record brings,
   * its bound) and again at its own commit, against what is in force THEN; the
   * judgement, the commit and the registration are one synchronous step. If a
   * person's or the host's act took the id or a name meanwhile, it is refused
   * in words; against another agent's act, the later commit stands (two acts read at one position cannot both
   * land: the second to commit is refused as moved, `heldGuard`). On any
   * other way out — a refusal, a throw, an abort — nothing was registered.
   */
  private agentAct(id: string, opts: DeclareAnalysisOptions, agentCall: AgentCallIdentity | undefined, approved: Approved | undefined, publication: PublicationScope, built: RegisteredAnalysis | undefined, rowsFixedByHostDoor: boolean): Promise<AnalysisCommit> {
    // the act's actor as its commit will name it: a cause the library cannot read throws here, before anything is done
    stampCause(opts.cause ?? { requestedBy: opts.as ?? this.defaultActor, computedBy: 'system' }, 'analyze', opts.as);
    // every refusal of an agent's act says how to name the actor when nobody did (`decideTaking` adds it to its own)
    const stated = this.actorStated(opts);
    const refuse = (kind: RegisteredAnalysis['kind'], detail: string): AnalysisCommit => ({
      analysisId: id,
      kind,
      result: { ok: false, reason: 'guard-failed', detail },
      gap: this.gapLedger.file('guard-failed', 'declareAnalysis', detail, id),
    });
    let module: RegisteredAnalysis | undefined;
    if (opts.def !== undefined) {
      module = built ?? registerAnalysisSlot(id, opts.def, this.builtinContext());
      const tooLarge = module.record === undefined ? undefined : declarationSizeRefusal(id, module.record);
      if (tooLarge !== undefined) return Promise.resolve(refuse(module.kind, refusalFor(tooLarge, stated)));
    }
    /** What the act runs: its own new declaration, or the one in force (a plain run, or the same record brought again). */
    const inForce = this.analysis(id);
    const how: Declaring | 'run' = module === undefined ? 'run' : this.declaringHow(id, module, true);
    const analysis = how === 'new' ? module : inForce;
    const declaration = this.declarationOf(id, analysis, opts, rowsFixedByHostDoor);
    // an id nothing declares: the act throws where it always did, naming it
    if (analysis === undefined) return Promise.reject(unknownAnalysis(id));
    const early = decideTaking(this.nameWorld(), declaration(how === 'new' ? 'this act' : undefined), []);
    if ('refusal' in early) return Promise.resolve(refuse(analysis.kind, early.refusal));
    /** How the act stands at its commit: a new declaration may meanwhile have become the very record in force. */
    let landing: Declaring | 'run' = how;
    return this.performAnalysis(id, opts, agentCall, approved, publication, analysis, {
      agent: true,
      rowsRead: (rows) => {
        const tooMany = opts.def !== undefined && module?.record !== undefined ? pairsRefusal(id, module.record, rows.length) : undefined;
        return tooMany === undefined ? undefined : refusalFor(tooMany, stated);
      },
      admit: (lands) => {
        if (how === 'new') landing = this.sameDeclaration(id, module!) ? 'same' : 'new';
        // a run of the declaration in force lands only if it still is: its commit carries the record it ran
        else if (this.analysis(id) !== inForce) return { refusal: refusalFor(`analysis "${id}" was declared again while this act ran — nothing landed; run it again to run the declaration now in force`, stated) };
        const decided = decideTaking(this.nameWorld(), declaration(landing === 'new' ? 'this act' : undefined), lands);
        return 'refusal' in decided ? decided : { supersedes: decided.supersedes, adopts: false };
      },
      confirm: (commitId) => {
        if (this.firstLandedDeclarer(id, analysis)) this.localDeclaredBy.set(id, commitId);
        if (landing !== 'new') return;
        this.localAnalyses.set(id, module!);
        this.localDeclaredBy.set(id, commitId);
      },
    });
  }

  /**
   * THE ONE RULE for a commit that carries a declaration, on replay: the
   * declaration it carries takes force, and its commit is who declared it —
   * unless it is the declaration already in force (the same record, carried
   * again by a plain run of it, or re-declared unchanged), whose declarer
   * stands, or the commit says it adopts an agent's declaration. So a plain
   * run never changes who declared a name, a definition's own analysis stays
   * the definition's, and a replay of the log, read in order, answers what
   * the live session answered.
   */
  private adoptDeclaration(id: string, module: RegisteredAnalysis, commitId: string, adopts: boolean): void {
    if (!adopts && this.sameDeclaration(id, module)) return;
    this.localAnalyses.set(id, module);
    this.localDeclaredBy.set(id, commitId);
  }

  /** Is `module` the declaration already in force under `id` — the same record, brought again? */
  private sameDeclaration(id: string, module: RegisteredAnalysis): boolean {
    const inForce = this.analysis(id)?.record;
    return inForce !== undefined && JSON.stringify(inForce) === JSON.stringify(module.record);
  }

  /**
   * WHO TAKES the names an act lands (`./names/decide.ts` · `Taking`), read at
   * the moment it is asked: the act's actor, who declared what it runs (the
   * declaration in force, or `'this act'`), the record, and the rows it chose
   * — rows it handed the run, or the table it named.
   */
  private declarationOf(id: string, analysis: RegisteredAnalysis | undefined, opts: DeclareAnalysisOptions, rowsFixedByHostDoor: boolean): (declarer: 'this act' | undefined) => Taking {
    return (declarer) => ({
      analysisId: id,
      // asked when the act is judged: an unreadable cause has already thrown by then, where it always did
      actor: stampCause(opts.cause ?? { requestedBy: opts.as ?? this.defaultActor, computedBy: 'system' }, 'analyze', opts.as).requestedBy,
      declarer: declarer ?? this.analysisDeclaredBy(id),
      record: analysis?.record,
      declares: declarer === 'this act',
      rows: { input: opts.input !== undefined, table: opts.table, defaultTable: this.defaultTable, fixedByHostDoor: rowsFixedByHostDoor },
      actorStated: this.actorStated(opts),
    });
  }

  /** Did anyone say who is acting: a `cause` or an `as` on the call, or an `as` when the session was opened? */
  private actorStated(opts: DeclareAnalysisOptions): boolean {
    return opts.cause !== undefined || opts.as !== undefined || this.actorStatedBySession;
  }

  /**
   * The act itself, over the analysis it runs. `gate` is the name rule's part
   * of it: `rowsRead` once its rows are read, `admit` synchronously before its
   * commit (a refusal, or what its commit records), and `confirm` with the
   * commit that landed. The names its commit lands are noted as being written
   * until its writes settle, however they settle (`./names/ledger.ts`).
   */
  private async performAnalysis(
    id: string,
    opts: DeclareAnalysisOptions,
    agentCall: AgentCallIdentity | undefined,
    approved: Approved | undefined,
    publication: PublicationScope,
    analysis: RegisteredAnalysis | undefined,
    gate: ActGate,
  ): Promise<AnalysisCommit> {
    const releases: (() => void)[] = [];
    try {
      return await this.performGated(id, opts, agentCall, approved, publication, analysis, gate, releases);
    } finally {
      for (const release of releases) release();
      gate.ended?.();
    }
  }

  private async performGated(
    id: string,
    opts: DeclareAnalysisOptions,
    agentCall: AgentCallIdentity | undefined,
    approved: Approved | undefined,
    publication: PublicationScope,
    analysis: RegisteredAnalysis | undefined,
    gate: ActGate,
    releases: (() => void)[],
  ): Promise<AnalysisCommit> {
    if (!analysis) throw unknownAnalysis(id);

    const table = opts.table ?? this.defaultTable;
    /** Nothing happened, and here is the sentence — the shape every refusal below answers with. */
    const refused = (gap: GapRow): AnalysisCommit => ({
      analysisId: id,
      kind: analysis.kind,
      result: { ok: false, reason: 'degenerate-fit', n: 0, fitDegenerate: true },
      gap,
    });
    /**
     * The rows could not be READ. When an ENGINE refused them the act was never
     * performed and nothing is known about the data — that is UNAVAILABLE, a
     * third outcome, and calling it a degenerate fit was a claim about rows
     * nobody ever saw. With no engine to refuse (no provider at all) there is
     * nothing to say about the data, and the judge's shape is the honest one.
     */
    const couldNotRead = (read: ReadRefusal, code: GapCode): AnalysisCommit => {
      const gap = this.gapLedger.file(code, 'declareAnalysis', read.rejected, id);
      return read.rejection === undefined
        ? refused(gap)
        : { analysisId: id, kind: analysis.kind, result: { ok: false, reason: 'unavailable', rejection: read.rejection }, gap };
    };
    // THE PERMISSION, FIRST OF ALL (./README.md, law 1; ../def/README.md law 6).
    // An analysis that reads a table BESIDE the one it runs over may do so only
    // where a declared relation joins the two. This is the cheapest judge on the
    // door — declaration against declaration, no row and no backend — so it is
    // asked before the columns are even fetched.
    const reads = analysis.def.reads ?? [];
    // AT THE CURSOR: a table an act cut is a table, and the edge it minted back
    // to its parent is a permission — on the branch that cut it, and nowhere else.
    const notPermitted = judgeAnalysisReads(id, table, reads, this.tablesAt(), this.relationsAt());
    if (notPermitted.length > 0) {
      return refused(this.gapLedger.file('guard-failed', 'declareAnalysis', notPermitted.join('; '), id));
    }
    // JUDGE NEXT (./README.md, law 1). An analysis that wants to be judged
    // against the table it reads is asked here, before a row is touched and
    // before a commit exists: the columns visible AT THE CURSOR, so a formula
    // over a column an earlier act derived is judged against what that act
    // actually left there (law 5). Almost every analysis declines this hook
    // and pays nothing for it.
    if (analysis.def.judgeTable) {
      const columns = await this.effectiveColumnsOf(table);
      if ('rejected' in columns) {
        return couldNotRead({ ...columns, rejected: `analysis "${id}" could not be judged against table "${table}": ${columns.rejected}` }, this.gapCodeFor(id, 'source', analysis));
      }
      const problems = analysis.def.judgeTable(table, columns);
      if (problems.length > 0) {
        return refused(this.gapLedger.file(this.gapCodeFor(id, 'invalid', analysis), 'declareAnalysis', problems.join('; '), id));
      }
    }
    // Resolve input (R11 / the demo's own split: columns-channel over the full
    // table, everything else over the selection). A backend rejection is filed
    // as a typed gap and short-circuits — never silently masked as empty (R14).
    let input: readonly Row[];
    let related: RelatedRows = NO_RELATED_ROWS;
    if (opts.input !== undefined) {
      if (analysis.def.requiresCompleteInput) return refused(this.gapLedger.file('guard-failed', 'declareAnalysis', 'This analysis requires the complete native selection; explicit input cannot vouch for it', id));
      input = opts.input;
      // WHY the related tables are still read: `reads` is a promise about the
      // ACT, not about where the own rows came from. A caller that brings its
      // own rows has not said the edges do not exist — and an analysis handed
      // `{}` for a table it declared would lay out an edgeless graph and call
      // it a success. Half an input is not an input (R14).
      const beside = await this.resolveRelatedRows(reads);
      if ('rejected' in beside) return couldNotRead(beside, 'needs-backend-data');
      related = beside.related;
    } else {
      const resolved = await this.resolveAnalysisInput(analysis.def.produces === 'columns', table, reads, analysis.def.requiresCompleteInput);
      if ('rejected' in resolved) return couldNotRead(resolved, this.gapCodeFor(id, 'source', analysis));
      input = resolved.rows;
      related = resolved.related;
    }
    // what the rows bound, before the analysis runs (an agent's keyed column: one value per row at most)
    const rowsRefusal = gate.rowsRead?.(input);
    if (rowsRefusal !== undefined) return refused(this.gapLedger.file('guard-failed', 'declareAnalysis', rowsRefusal, id));

    const baseCause: Cause = opts.cause ?? { requestedBy: opts.as ?? this.defaultActor, computedBy: 'system' };
    const stamped = stampCause(baseCause, 'analyze', opts.as); // computedBy FORCED to 'system' (R1)

    /** The declaration a derived TABLE is minted from — present exactly for an aggregate ({@link aggregateOf}). */
    const aggregate = this.aggregateOf(analysis);
    /** …and the DECLARED table this act fills, when the def says it fills one ({@link writeFilledTable}). */
    const fills = tableFilledBy(this.runtime.def, id);
    let hypothesis: AnalysisCommit['hypothesis'];
    let fdrStep: FdrStep | undefined;
    /** The row as the test's own commit will carry it; empty until a test has been stepped. */
    let rowOnTheCommit: { readonly ledgerRow?: FdrStep } = {};
    // THE SINK JUDGES AND HOLDS; THE BUDGET IS SPENT AFTER THE RUN.
    //
    // The sink is called from inside the analysis, while code this library did
    // not write is still running. It used to step the error budget right there,
    // so anything that happened next was too late to matter: a module that
    // reported a result and then threw had spent a step with no commit behind
    // it, and one that reported twice had spent two steps for one commit.
    //
    // So the sink only judges what it is handed and keeps ONE result:
    //  - a value that is not a p-value is refused (`defineAnalysis` already
    //    refuses its own judge's; a hand-written module is not built by it,
    //    and a `NaN` would spend budget on a number that can never reject);
    //  - a second result is refused — one declared test, one result.
    // A refusal is thrown from the sink and thrown again after the run, so a
    // module that swallows it cannot land the act as an ordinary analysis. The
    // stepper is stepped once, below, only when the run came back with a result.
    let sinkRefusal: Error | undefined;
    const refuse = (why: string): never => {
      sinkRefusal ??= new Error(`vizfootprint: analysis "${id}" ${why}`);
      throw sinkRefusal;
    };
    const run = await analysis.run(input, {
      related,
      timestamp: ++this.testClock,
      sink: (h) => {
        // only a declared test lands a test commit; a result from anything else would spend a
        // step the log has no record of, and a replay of that log would stand looser than this session
        if (analysis.kind !== 'test') refuse(`reported a test result, but is declared as "${analysis.kind}", not as a test`);
        if (hypothesis !== undefined) refuse('reported a second test result — one declared test has one result');
        if (!isPValue(h.pValue)) refuse(`reported the p-value ${String(h.pValue)} — a p-value is a finite number in [0,1]`);
        hypothesis = h;
      },
    });
    if (sinkRefusal !== undefined) throw sinkRefusal;

    // R14: a degenerate result lands NOTHING (no commit) and spends NO wealth
    // (the sink never fired) — the honest flag is the whole answer.
    if (!run.result.ok) {
      return { analysisId: id, kind: analysis.kind, result: run.result };
    }
    // the names this act would land (`./names/`): the run produced them; an agent's act is judged on
    // them at its commit, and from its commit until its writes settle they are noted as being written
    const output = run.result.output;
    // WHERE ITS VALUES LAND, judged after the run and before anything lands: over another table they
    // are placed by row key or the act is refused — never written by position (`placementFor`)
    const pending = this.placementFor(id, table, input, output, opts.input !== undefined);
    const placing = pending instanceof Promise ? await pending : pending;
    if (placing !== undefined && 'refusal' in placing) return refused(this.gapLedger.file(this.gapCodeFor(id, 'invalid', analysis), 'declareAnalysis', placing.refusal, id));
    if (placing !== undefined && 'rejected' in placing) return couldNotRead(placing, this.gapCodeFor(id, 'source', analysis));
    /** …and the record says so: the table the values landed on and what did not meet a row, present only when it is not the table they were computed over. */
    const landsOn = placing === undefined || placing.placement.landsOn === table ? {} : { landsOn: placing.placement.landsOn, missing: placing.placement.missing, unplaced: placing.placement.unplaced };
    const lands: LandedName[] =
      output.as === 'columns'
        ? Object.keys(output.columns).map((name) => ({ kind: 'column', name, table: output.table }))
        : output.as === 'table' && aggregate !== undefined
          ? [{ kind: 'table', name: output.name, table: output.name }]
          : output.as === 'table' && fills !== undefined
            ? [{ kind: 'table', name: fills, table: fills }]
            : [];
    // an approval's position is judged again here, with nothing awaited before the commit and before the budget is
    // spent: the reads and the run above may have let another act land (`positionGuard` says the same of every door)
    const shownAt = approved?.asOf;
    if (shownAt !== undefined && shownAt !== this.offerStamp()) {
      return refused(this.gapLedger.file('stale-offer', 'declareAnalysis', this.movedSince(shownAt), id));
    }
    // …and so is the position the act read its rows at (`heldGuard`): no column, no budget, no commit lands elsewhere
    const movedUnder = this.movedFrom(publication.readAt);
    if (movedUnder !== undefined) return refused(this.gapLedger.file('stale-offer', 'declareAnalysis', movedUnder, id));
    // THE NAME RULE'S LAST WORD, with no await between it and the commit (`./names/decide.ts`)
    const admitted = gate.admit(lands);
    if ('refusal' in admitted) return refused(this.gapLedger.file('guard-failed', 'declareAnalysis', admitted.refusal, id));

    // the test produced a result and nothing refused it: spend the budget now, exactly once
    if (hypothesis !== undefined) {
      fdrStep = this.fdrStepper.step(hypothesis);
      // frozen where it LANDS, like a commit and like a gap row: an audit row
      // is finished the moment it is written, and `ledger()` copies the list
      // but shares the rows
      this._ledger.push(deepFreeze(fdrStep));
      rowOnTheCommit = ledgerRowToRecord(fdrStep);
    }

    // Land ONE cause-tagged provenance commit for the invocation.
    const analysisViewId = `${ANALYSIS_VIEW_PREFIX}${id}`; // single-sourced wire prefix (BR-1)
    let landField = ANALYSIS_FIELD;
    // THE ACT, in enough detail to perform it again: the id, the TABLE IT READ,
    // and — when the analysis is one that CAN be written down — its own
    // declaration. The slot used to carry the id alone, which the `viewId`
    // already said; then the table, without which a replay had to guess which
    // rows an act ran over. The declaration is the last piece: an analysis
    // built from a builtin record is data all the way down, so a log holding
    // one is enough to perform it again with nothing registered first. A module
    // carries none, because a function cannot ride. See {@link AnalysisAct}.
    const declaration = {
      ...(analysis.record !== undefined ? { def: analysis.record } : {}),
      ...(admitted.adopts ? { adopts: true as const } : {}),
      ...(admitted.supersedes.length > 0 ? { supersedes: admitted.supersedes } : {}),
    };
    const dataStamp = this.dataStampFor(table);
    let landValue: unknown = { id, table, ...landsOn, ...declaration } satisfies AnalysisAct;
    if (analysis.kind === 'test' && hypothesis) {
      // The L1-native test emission: a point commit on the reserved 'pValue'
      // field (fromLog re-derives it; R6 holds — brushes never land here). The
      // slot carries the ACT and the p-value together: this lane's value used
      // to be the bare number, which named neither the analysis nor the table
      // it read — so a test that ALSO writes columns could not be replayed.
      landField = TEST_ANALOG_FIELD;
      // …and the ROW IT GOT, computed just above: the one thing a replay cannot
      // otherwise know is what this test was judged against where it was made.
      landValue = { id, table, ...landsOn, ...declaration, pValue: hypothesis.pValue, ...rowOnTheCommit } satisfies TestAct;
    }
    const { record } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: this.nextId(),
      parent: this._cursor, // R8 branch-on-act: declaring from a past cursor branches first, then lands
      ...(opts.correlationId !== undefined ? { correlationId: opts.correlationId } : {}),
      // WHICH DATA THIS ACT WAS TRUE OF — the table it READ, when that is not the
      // session's default. The session's own hook answers for the default table,
      // which is a different table's version for an act over another one; an
      // aggregate stamped that way would claim a version its rows never came from.
      ...(dataStamp === undefined ? {} : { data: dataStamp }),
      viewId: analysisViewId,
      actorMeta: { actor: 'system' },
      kind: 'point',
      field: landField,
      value: landValue,
      cause: stamped,
    });
    // the act brought its own declaration: it takes force now that its commit landed, before anything is told
    gate.confirm(record.id);
    // …and the names it lands are held from this commit on, while their values are written
    if (lands.length > 0) releases.push(this.names.landing(id, lands));
    this.landed(record);

    // R11: a columns-channel output materializes back into the data space so it
    // re-enters as ordinary, filterable columns.
    let materialized: string[] | undefined;
    /** logical name → the store slot this act landed it in, for the provenance keys below. */
    let slots: ReadonlyMap<string, string> = EMPTY_SLOTS;
    let gap: AnalysisCommit['gap'];
    if (run.result.output.as === 'columns') {
      const written = await this.writeColumns(id, run.result.output, run.snapshot, record.id, 'declareAnalysis', analysis, gate.agent, placing);
      materialized = written.materialized;
      slots = written.slots;
      gap = written.gap;
    } else if (run.result.output.as === 'table' && aggregate !== undefined) {
      // …and a table-channel output lands the same way, one level out: an
      // aggregate re-enters the data space as an ordinary, readable table.
      gap = this.writeTable(id, run.result.output, aggregate, table, record.id, 'declareAnalysis', analysis, gate.agent);
    } else if (run.result.output.as === 'table' && fills !== undefined) {
      // …or into the DECLARED table the def says this act fills, which re-enters
      // nothing: it was already a table, with its own columns, key and relations.
      // The aggregate is asked FIRST and keeps precedence — its record rides the
      // commit and mints its own table, which is what a replay rebuilds from. A
      // def can never reach this line with both (the def door refuses an
      // aggregate in `filledBy`); a session-local override that registers one
      // lands what its own record says, exactly as it always did.
      gap = this.writeFilledTable(id, run.result.output, fills, table, record.id, 'declareAnalysis', analysis);
    }

    // ── L6 provenance capture (collect during the run, never post-process) ──────
    // A full-table columns transform has NO selection dependency (its input is
    // the whole table, not the selection) — record an EMPTY input-selection set
    // so `why()` honestly excludes an active-but-unused filter (minimality). Any
    // other channel ran over the selection, so the active filter commits ARE the
    // causal input.
    //
    // A RELATED table is the exception, and it is not an exception to the rule
    // but the rule applied honestly: the own table was read whole, but a table
    // read BESIDE it was read under its own clauses, so the brush that shaped
    // it really is a causal input — and `why()` must say so or it lies.
    const relatedCommitIds = this.relatedSelectionCommitIds(related);
    const inputSelectionCommitIds =
      analysis.def.produces === 'columns' && opts.input === undefined
        ? relatedCommitIds
        : [...new Set([...this.activeFilterCommits.values(), ...relatedCommitIds])];
    const baseProv: WhyProvenance = {
      analysisId: id,
      declaringCommitId: record.id,
      inputSelectionCommitIds,
      ...(run.snapshot ? { snapshot: run.snapshot } : {}),
      ...(opts.correlationId !== undefined ? { correlationId: opts.correlationId } : {}),
      ...(fdrStep ? { fdrStep } : {}),
    };
    if (output.as === 'columns') {
      this.noteColumnProvenance(slots, baseProv);
      // A `kind:'test'` analysis is a HYPOTHESIS whichever channel it produced
      // on. `why({kind:'hypothesis'})` names it by its analysis id, and the
      // columns channel must not be the reason that question has no answer —
      // the test really ran, and its ledger row is right there in `baseProv`.
      if (analysis.kind === 'test') this.noteAnalysisProvenance(id, baseProv);
    } else if (output.as === 'scalar') {
      const kernelKey = recordedScalarKey(run.snapshot, output);
      this.noteAnalysisProvenance(id, { ...baseProv, ...(kernelKey !== undefined ? { kernelKey } : {}) });
    } else {
      // table / geometry — indexed for `why({kind:'hypothesis'})`; no scalar key
      // (kernel tier reports `kernel-key-unresolved`, honestly).
      this.noteAnalysisProvenance(id, baseProv);
    }

    return {
      analysisId: id,
      kind: analysis.kind,
      result: run.result,
      commit: record,
      ...(hypothesis ? { hypothesis } : {}),
      ...(fdrStep ? { fdrStep } : {}),
      ...(materialized ? { materialized } : {}),
      ...(placing !== undefined ? { placement: placing.placement } : {}),
      ...(gap ? { gap } : {}),
    };
  }

  /** File one invocation's provenance under its analysis id, appended — a re-run never erases the run before it (they may be on different branches). */
  private noteAnalysisProvenance(analysisId: string, prov: WhyProvenance): void {
    const made = this.whyByAnalysisId.get(analysisId);
    if (made) made.push(prov);
    else this.whyByAnalysisId.set(analysisId, [prov]);
  }

  /**
   * The invocation a hypothesis NAME asks about at a position — the exact law
   * {@link slotForColumn} states for a column name, and for the same reason.
   * The run on the branch in front of you is the one you mean (the LAST of
   * them, since a re-run supersedes). Off every such branch the name still
   * answers IF exactly one act in this session ever ran it, which is what keeps
   * `why()` working after the branch that ran it is archived or switched away
   * from (TL-1: parking a path must not destroy the statistics). Only when
   * SEVERAL runs made that name and none is here is there no answer, because
   * any one of them would be a guess.
   */
  private provenanceForAnalysis(analysisId: string, at: string | null): WhyProvenance | undefined {
    const made = this.whyByAnalysisId.get(analysisId);
    if (made === undefined) return undefined;
    const onPath = new Set(this.branchPath(at).map((r) => r.id));
    for (let i = made.length - 1; i >= 0; i--) {
      const prov = made[i] as WhyProvenance;
      if (onPath.has(prov.declaringCommitId)) return prov;
    }
    return made.length === 1 ? made[0] : undefined;
  }

  // ── proposeChart (RP-3: ledger-gated agent-authored charts) ──────────────────

  /**
   * The agent-authored charts registered THIS SESSION — deliberately NOT
   * branch-scoped, and the reason is the FDR ledger beside it.
   *
   * A proposal spends multiplicity budget the moment it is made, and this
   * library's standing law is that the ledger counts every test a walker ran,
   * archived paths included ("parking a path must not destroy the statistics",
   * TL-1). A chart IS a ledgered claim: `ledgered: true`, `ledgerStep: n`. If
   * `charts()` hid a chart when you walked to another path, the ledger would
   * still be charging you for a claim you could no longer see — which is the
   * one shape of dishonesty the FDR surface exists to prevent. So the register
   * sits on the same side of the line as `_ledger` and `gapLedger`: a
   * session-local record of what this walker did, not a fold of the trace.
   *
   * Two consequences are stated rather than hidden. A chart proposed on a path
   * you have left still renders (its spec is branch-independent; only its
   * CLAIM was made at a moment, and `view.commitId` names that moment for
   * anyone who wants to check). And a replay of the log rebuilds no charts at
   * all, which is why `adoptPath` skips a chart commit and says so: a proposal
   * is re-proposed, never replayed. See `README.md`, law 5.
   */
  charts(): readonly ChartView[] {
    return [...this._charts.values()];
  }

  async proposeChart(input: ProposeChartInput, opts: { as?: Actor; agentCall?: AgentCallIdentity; approval?: StatedApproval } = {}): Promise<ProposeChartResult> {
    return this.withPublication('proposeChart', async (publication) => {
      const identity = parseAgentCall(opts.agentCall, { optional: true });
      if (!identity.ok) return { ok: false, gap: this.gapLedger.file('guard-failed', 'proposeChart', identity.detail, input.id) };
      const agentCall = identity.identity;
      // who approved the proposal, as the host states it beside it (`./approvedAct.ts`): on both commits it lands
      const stated = readApproved(opts.approval);
      if (!stated.ok) return { ok: false, gap: this.gapLedger.file('guard-failed', 'proposeChart', stated.detail, input.id) };
      const approved = stated.approved;
      // a position the approver was shown: judged here and again below, with nothing awaited before the two commits
      const elsewhere = (): ProposeChartResult | undefined => approved?.asOf === undefined || approved.asOf === this.offerStamp()
        ? undefined
        : { ok: false, gap: this.gapLedger.file('stale-offer', 'proposeChart', this.movedSince(approved.asOf), input.id) };
      /** …and the position the chart's columns were read at (`heldGuard`), once they have been read. */
      const movedUnder = (): ProposeChartResult | undefined => {
        const moved = this.movedFrom(publication.readAt);
        return moved === undefined ? undefined : { ok: false, gap: this.gapLedger.file('stale-offer', 'proposeChart', moved, input.id) };
      };
      const movedAtDoor = elsewhere();
      if (movedAtDoor !== undefined) return movedAtDoor;
      const { id, spec, correlationId } = input;
      const as = opts.as;
      const file = (code: GapCode, detail: string, target?: string): ProposeChartResult => ({
        ok: false,
        gap: this.gapLedger.file(code, 'proposeChart', detail, target),
      });

      // 0. the id must be a usable, unique handle (a re-used id would collide the view/ledger row).
      if (typeof id !== 'string' || id.trim().length === 0) {
        return file('chart-invalid-spec', 'chart id must be a non-empty string', typeof id === 'string' ? id : '');
      }
      if (this._charts.has(id)) {
        return file('chart-hypothesis-rejected', `a chart with id "${id}" was already proposed — pick a fresh id`, id);
      }

      // 1 + 2. schema-valid → capability-check, via the pure runtime-free shape
      //        gate (no Vega-Lite in the library; the bridge shares this gate).
      const gate = gateChartSpec(spec);
      if (!gate.ok) {
        const code: GapCode =
          gate.reason === 'invalid-spec'
            ? 'chart-invalid-spec'
            : gate.reason === 'unsupported-composition'
              ? 'chart-unsupported-composition'
              : 'chart-transforms-not-owned';
        return file(code, gate.detail, id);
      }

      // 3. hypothesis grounding: the chart CLAIMS a relationship over the fields it
      //    encodes — those must be REAL, branch-visible columns, else the claim is
      //    over nothing. A rejected hypothesis the agent reads back and repairs.
      const cols = await this.effectiveColumnsOf(this.defaultTable);
      if ('rejected' in cols) return file('needs-backend-data', cols.rejected, id);
      const fields = gate.facts.encodedFields;
      if (fields.length === 0) {
        return file('chart-hypothesis-rejected', 'the chart encodes no data field — it makes no claim to ledger', id);
      }
      const known = new Set(cols.map((c) => c.name));
      const missing = fields.filter((f) => !known.has(f));
      if (missing.length > 0) {
        return file(
          'chart-hypothesis-rejected',
          `the chart claims a relationship over column(s) absent from "${this.defaultTable}": ${missing.join(', ')}`,
          missing.join(', '),
        );
      }

      // ── every gate passed: register the hypothesis in the LORD++ ledger BEFORE it renders ──
      // A chart is AGENT-computed (not system): keep `computedBy` as authored,
      // UNLIKE `analyze` (which R1-forces 'system'). validateCause is the R12 gate.
      const validated = validateCause(input.cause ?? { requestedBy: as ?? this.defaultActor, computedBy: as ?? this.defaultActor });
      const requestedBy: Actor = as ?? validated.requestedBy;
      const computedBy: Actor = as ?? validated.computedBy;
      const stamped: Cause = { requestedBy, computedBy, ...(validated.intent !== undefined ? { intent: validated.intent } : {}) };
      const claim = typeof input.claim === 'string' && input.claim.length > 0 ? input.claim : `${fields.join(' vs ')} reveals a relationship`;

      // The spec's wire form is rendered HERE, while this is still a judgement
      // and nothing has moved. `gateChartSpec` judges the spec's SHAPE, not
      // whether it can be written down: a spec carrying a BigInt, or a reference
      // back to itself, passes every gate above and then makes `JSON.stringify`
      // throw. That throw used to happen BETWEEN the two commits this act lands —
      // after the FDR ledger had spent a step and the `pValue` hypothesis commit
      // was already history — leaving a chart that half-exists: a ledgered claim,
      // on the trace, for a chart with no spec and no view. Refused up here, the
      // act simply does not happen.
      let payload: string;
      try {
        payload = JSON.stringify({ spec, claim, authoredBy: computedBy });
      } catch (error) {
        return file('chart-invalid-spec', `the chart spec cannot be written to the trace — it must be plain JSON: ${messageOf(error)}`, id);
      }
      // the columns were read from the engine above, so another act may have landed meanwhile
      const movedSinceDoor = elsewhere() ?? movedUnder();
      if (movedSinceDoor !== undefined) return movedSinceDoor;

      // (a) the ledgered hypothesis — an UNTESTED visual claim entered at p = 1.0:
      //     it COSTS multiplicity budget (an agent cannot fish charts for free) but
      //     can never be a discovery (reject is always false at p=1). Landed as a
      //     `pValue` commit so `hypothesisRecordsFromLog` re-derives it on replay.
      const hRecord: HypothesisRecord = { hypothesisId: correlationId ?? id, pValue: 1, timestamp: ++this.testClock };
      const fdrStep = this.fdrStepper.step(hRecord);
      this._ledger.push(deepFreeze(fdrStep)); // an audit row is finished when it lands (see the other push site)
      const { record: hypothesisCommit } = publication.commit({
        ...(agentCall !== undefined ? { agentCall } : {}),
        ...approvalOf(approved),
        id: this.nextId(),
        parent: this._cursor, // R8 branch-on-act: proposing from a past cursor branches first
        ...(correlationId !== undefined ? { correlationId } : {}),
        viewId: chartViewId(id),
        actorMeta: { actor: computedBy },
        kind: 'point',
        field: TEST_ANALOG_FIELD,
        // ONE shape on this lane, for every writer of it: the act, and the
        // p-value it entered at. A chart's act is the chart, read over the table
        // its claim was judged against just above.
        value: { id, table: this.defaultTable, pValue: 1, ...ledgerRowToRecord(fdrStep) } satisfies TestAct,
        cause: stamped,
      });
      this.landed(hypothesisCommit);

      // (b) register the chart as a session view (the render source). The gated
      //     spec is stored as a JSON STRING (inert like the annotation note — the
      //     log's clause factory takes a primitive value), so it round-trips
      //     structuredClone + JSON with the rest of the log. Rendered above, in
      //     the judge phase — nothing between the two commits may throw.
      const { record: specCommit } = publication.commit({
        ...(agentCall !== undefined ? { agentCall } : {}),
        ...approvalOf(approved),
        id: this.nextId(),
        parent: this._cursor,
        ...(correlationId !== undefined ? { correlationId } : {}),
        viewId: chartViewId(id),
        actorMeta: { actor: computedBy },
        kind: 'point',
        field: CHART_FIELD,
        value: payload,
        cause: stamped,
      });
      this.landed(specCommit);

      const hypothesis: ChartHypothesis = { chartId: id, claim, authoredBy: computedBy, tested: false, pValueUsed: 1, fdrStep };
      const view: ChartView = {
        chartId: id,
        viewId: chartViewId(id),
        spec,
        claim,
        authoredBy: computedBy,
        commitId: specCommit.id,
        ledgerStep: fdrStep.step,
      };
      this._charts.set(id, deepFreeze(view)); // a proposed chart is finished when it lands: `charts()` and `overview().charts` hand it out

      return { ok: true, chartId: id, view, hypothesis, commit: specCommit, fdrStep };
    });
  }

  /**
   * The act a derived column NAME asks about. `why({ kind: 'column' })` names a
   * column the way a person does, and two branches may both have computed one
   * by that name, so the name alone is not always an answer.
   *
   * The cursor's branch decides when it can: the `risk` in front of you is the
   * one you ask about. Off every such branch the name still answers IF exactly
   * one act in this session ever produced it — which is what keeps `why()`
   * working after the branch that made the column is archived or switched away
   * from (TL-1: parking a path must not destroy the statistics). Only when
   * SEVERAL acts made that name and none is on this branch is there no answer,
   * because any one of them would be a guess — and a guess is precisely the
   * failure this whole area exists to remove.
   */
  private slotForColumn(column: string): string | undefined {
    for (const table of this.tablesAt()) {
      const hit = this.derivedAt(table).get(column);
      if (hit) return hit.physical;
    }
    const made = this.whyColumnSlots.get(column);
    return made?.length === 1 ? made[0] : undefined;
  }

  // ── L6 why(target) ─────────────────────────────────────────────────────────────
  why(target: WhyTarget, opts: { agentEventLog?: readonly AgentEventFrame[] } = {}): WhyResult {
    if (target.kind === 'prose') return this.whyProse(target, opts);
    // R1: the two view-shaped targets ride the SAME join below — only the way
    // this session builds their sources differs, and each has its own anchor law.
    if (target.kind === 'selection') return this.whySelection(target, opts);
    if (target.kind === 'chart') return this.whyChart(target, opts);
    const prov = target.kind === 'column'
      ? this.whyByColumn.get(this.slotForColumn(target.column) ?? target.column)
      : this.provenanceForAnalysis(target.analysisId, this._cursor);
    if (!prov) return { ok: false, missing: 'no-such-target', target };
    const declaringPath = this.branchPath(prov.declaringCommitId);
    return why(target, {
      // The records this answer may name are the DECLARING COMMIT's own
      // ancestry — the target's position, not the reader's. `why()` validates
      // every id it is handed against this list before letting it into the
      // commit set, so scoping it here is what stops an id from another branch
      // (a stale one, or one an agent supplied) being reported as provenance
      // for an act that never saw it. It costs no honest answer: an act's input
      // selections are, by construction, on the act's own path. Note the anchor
      // may legitimately be off the CURSOR's branch — see `slotForColumn`.
      vizRecords: declaringPath,
      // never admitted — only so a dropped id can say "another branch" instead of the untrue "the log does not hold it"
      commitsElsewhere: commitsElsewhereThan(this.log.records, declaringPath),
      declaringCommitId: prov.declaringCommitId,
      inputSelectionCommitIds: prov.inputSelectionCommitIds,
      ...(prov.snapshot ? { kernelSnapshot: prov.snapshot } : {}),
      ...(prov.kernelKey !== undefined ? { kernelKey: prov.kernelKey } : {}),
      ...(prov.correlationId !== undefined ? { correlationId: prov.correlationId } : {}),
      ...(opts.agentEventLog ? { agentEventLog: opts.agentEventLog } : {}),
      ...(prov.fdrStep ? { fdrStep: prov.fdrStep } : {}),
    });
  }

  /**
   * `why()` over a view's words: the `describe` commit that landed them is the
   * anchor; the selections live when they landed are the input; the proposal
   * they were accepted from, the commit their basis names and the commits their
   * spans cite ride as related commits; a basis that quotes an analysis
   * inherits that analysis's kernel slice. Words the declaration itself carries
   * have no commit — an honest `declared-in-def`.
   */
  private whyProse(target: Extract<WhyTarget, { kind: 'prose' }>, opts: { agentEventLog?: readonly AgentEventFrame[] }): WhyResult {
    const entry = [...foldStateAt(this.log.records, this._cursor).values()].find(
      (e): e is Extract<FoldEntry, { kind: 'prose' }> => e.kind === 'prose' && e.viewId === target.viewId && e.slot === target.slot,
    );
    if (entry === undefined) {
      // no describe commit on this branch (or the last one said null = back to the declaration)
      const declared = this.runtime.prose.get(target.viewId)?.[target.slot] !== undefined;
      if (!declared && target.viewId !== DASHBOARD_PROSE_ID && !isNoteSubject(target.viewId) && !this.holdsView(target.viewId)) return this.unknownViewMiss(target);
      return { ok: false, missing: declared ? 'declared-in-def' : 'no-such-target', target };
    }
    const landing = this.recordAt(entry.commitId)!; // the fold entry names a commit of this log
    // The words' OWN position: root→the commit that landed them. Everything
    // this answer may name is drawn from it, so a ref or a basis pointing at
    // another branch is dropped rather than reported as provenance — the same
    // honesty the door applies when the words are written (see `proseWorld`),
    // applied again on the way out, because a log restored from the wire or
    // written before that door existed can still carry one.
    const path = this.branchPath(landing.id);
    const record = entry.record as unknown as ProseRecord;
    const inputSelectionCommitIds = [...foldStateAt(this.log.records, landing.id).values()].flatMap((e) => (e.kind === 'selection' ? [e.commitId] : []));
    const related: { id: string; kind: 'proposal' | 'basis' | 'ref' }[] = [];
    if (record.author.acceptedFrom !== undefined) related.push({ id: record.author.acceptedFrom, kind: 'proposal' });
    if (typeof record.basis?.atCommit === 'string') related.push({ id: record.basis.atCommit, kind: 'basis' });
    for (const ref of record.refs ?? []) if (ref.commit !== undefined) related.push({ id: ref.commit, kind: 'ref' });
    // the analysis the words quote is resolved at the WORDS' position, not the reader's: they quoted the run they were standing in front of
    const quoted = record.basis?.analysisId !== undefined ? this.provenanceForAnalysis(record.basis.analysisId, landing.id) : undefined;
    return why(target, {
      vizRecords: path,
      // never admitted — only so a dropped id can say "another branch" instead of the untrue "the log does not hold it"
      commitsElsewhere: commitsElsewhereThan(this.log.records, path),
      declaringCommitId: landing.id,
      inputSelectionCommitIds,
      relatedCommits: related,
      ...(landing.correlationId !== undefined ? { correlationId: landing.correlationId } : {}),
      ...(quoted?.snapshot ? { kernelSnapshot: quoted.snapshot } : {}),
      ...(quoted?.kernelKey !== undefined ? { kernelKey: quoted.kernelKey } : {}),
      ...(quoted?.fdrStep ? { fdrStep: quoted.fdrStep } : {}),
      ...(opts.agentEventLog ? { agentEventLog: opts.agentEventLog } : {}),
    });
  }

  /**
   * `why({kind:'selection'})` — R2: the anchor is the commit that LANDED the
   * view's live selection. The input is the OTHER views' clauses live at THAT
   * moment (the neighbourhood a walk was walked under, the filter a match was
   * matched beneath) — read at the landing's own position, never the reader's
   * (R5) — and `origin` / `replaced` / `sibling` name the act that put it there.
   *
   * A view holding nothing is not a view with an empty selection: a cleared
   * brush is gone, so there is no act to be the reason for.
   */
  private whySelection(target: Extract<WhyTarget, { kind: 'selection' }>, opts: { agentEventLog?: readonly AgentEventFrame[] }): WhyResult {
    const anchorId = this.activeFilterCommits.get(target.viewId);
    if (anchorId === undefined) {
      // Two different sentences on purpose: a view that is not on this
      // dashboard cannot hold a selection at all, and a view that is here and
      // holds nothing has none AT THIS CURSOR. They send a reader to two
      // different places — one to the definition, one to a seek.
      return this.holdsView(target.viewId) ? { ok: false, missing: 'nothing-live', target } : this.unknownViewMiss(target);
    }
    // the fold names a commit of THIS log: every live clause was landed by a door that records its commit beside it
    const landing = this.recordAt(anchorId)!;
    const relatives = this.selectionRelatives(landing);
    const path = [...this.branchPath(landing.id), ...this.lineageTail(landing.id, relatives)];
    const inputSelectionCommitIds = [...foldStateAt(this.log.records, landing.id).values()].flatMap((e) =>
      e.kind === 'selection' && e.viewId !== target.viewId ? [e.commitId] : [],
    );
    return why(target, {
      vizRecords: path,
      // never admitted — only so a dropped id can say "another branch" instead of the untrue "the log does not hold it"
      commitsElsewhere: commitsElsewhereThan(this.log.records, path),
      declaringCommitId: landing.id,
      inputSelectionCommitIds,
      relatedCommits: relatives,
      ...(landing.correlationId !== undefined ? { correlationId: landing.correlationId } : {}),
      ...(opts.agentEventLog ? { agentEventLog: opts.agentEventLog } : {}),
    });
  }

  /**
   * R5 — the commits the TARGET ITSELF named that stand on this cursor's
   * lineage but LATER than the anchor. One rule, because two targets need it
   * for the same reason:
   *
   *   - a BATCH is ONE gesture, and `applySaved` lands its conditions in
   *     SEQUENCE, so whichever condition anchors an answer, the rest of the
   *     batch is newer than it;
   *   - a DERIVED COLUMN is deliberately not an anchor candidate (it made a
   *     column, it did not shape a picture), so the act that computed one can
   *     be newer than the chart's newest shaping act.
   *
   * In both cases those commits stand on this very lineage — not another
   * branch — and dropping them as `off-branch` would tell a reader that their
   * own act happened somewhere else, which is false. The lineage check is what
   * keeps R5 intact: an id from a branch this cursor has LEFT stays out, and
   * `why()` reports it dropped.
   */
  private lineageTail(anchorId: string, named: readonly RelatedCommit[]): CommitRecord[] {
    const ids = new Set(named.map((c) => c.id));
    if (ids.size === 0) return []; // the target named nothing, so the anchor's own path is the whole world
    const ancestry = new Set(this.branchPath(anchorId).map((r) => r.id));
    return this.branchPath(this._cursor).filter((r) => ids.has(r.id) && !ancestry.has(r.id));
  }

  /**
   * The rows a MISS names (`WhyTargetMiss.reached`): every commit the target
   * named that stands on THIS branch, in branch order (root → cursor), one row
   * per commit with the first role it was named in. This is the admission
   * `why()` gives a related commit (`src/why/why.ts` · `addViz`: validated
   * against the branch path, an id off it dropped and never admitted; one row
   * per id, the first role wins), applied here because a miss makes no `why()`
   * call to give it — and the walk `lineageTail` makes, with no anchor whose
   * ancestry could exclude anything. An id off this branch — a derived-column
   * act on a path this cursor has left — stays out, exactly as `why()` drops it.
   */
  private reachedOnBranch(named: readonly RelatedCommit[]): RelatedCommit[] {
    const byId = new Map<string, RelatedCommit>();
    for (const c of named) if (!byId.has(c.id)) byId.set(c.id, c); // the first role a commit was named in wins, as in `why()`
    if (byId.size === 0) return []; // the target named nothing, so there is nothing to place on the branch
    return this.branchPath(this._cursor).flatMap((r) => {
      const row = byId.get(r.id);
      return row === undefined ? [] : [row];
    });
  }

  /**
   * R2 — what PUT this selection here. An undo names the commit it reverted
   * (`origin`, from `cause.revertOf`); everything else that landed in the same
   * batch — one `correlationId`, e.g. one `applySaved` landing several
   * conditions, or the analysis a tool call ran beside its select: a sibling is
   * any act of the same GESTURE, not only a selection — rides as `sibling`,
   * except a clear that was only making room
   * for a saved picture (`cause.replacedBy`), which gets the more specific
   * `replaced`. The correlationId threads the agent tier here exactly as it
   * does for every other target: a batch and a tool call share one key.
   */
  private selectionRelatives(landing: CommitRecord): RelatedCommit[] {
    const out: RelatedCommit[] = [];
    if (landing.cause.revertOf !== undefined) out.push({ id: landing.cause.revertOf, kind: 'origin' });
    if (landing.correlationId === undefined) return out; // nothing threads a batch, so this selection landed alone
    for (const rec of this.log.records) {
      if (rec.id === landing.id || rec.correlationId !== landing.correlationId) continue;
      out.push({ id: rec.id, kind: rec.cause.replacedBy !== undefined ? 'replaced' : 'sibling' });
    }
    return out;
  }

  /**
   * R3 — the clauses that REACH this view through the link graph, each named by
   * the commit that landed it and qualified by what the edge does with it here.
   *
   * WHY no `at` parameter: the reaching set is read from the LIVE fold, and the
   * live fold IS the cursor — `rebuildFold` is what a seek does. A CLEARED
   * source that still reaches (its edge's `onClear` says `leave` or
   * `excludeAll`) is named by its clearing commit: that is the act that shaped
   * what this view shows.
   */
  private reachingCommits(viewId: string): RelatedCommit[] {
    // A clause this view's table cannot judge filtered NOTHING, and a commit
    // that shaped nothing is not provenance. It is MARKED here rather than
    // dropped (law 3 — omit, never deny) and `whyChart` keeps it off the anchor.
    // SYNCHRONOUS, with no engine in the room: the definition's columns, and
    // where it declares none, what the engine LANDED — learned once at build
    // (`tableReachAt`). A table nothing describes leaves the marker absent, and
    // the answer is exactly what it was before (`narrowedByDef`).
    const table = this.tableFor(viewId);
    const reach = this.tableReachAt();
    return this.clausesFor(viewId).flatMap((c) => {
      // the two maps are disjoint by construction (`clausesReaching` lists a
      // source that is selecting again only once, from the live map), so the
      // cleared record is asked FIRST and answers for itself
      const cleared = this.clearedFilters.get(c.from);
      const commitId = cleared === undefined ? this.activeFilterCommits.get(c.from) : cleared.clearedBy;
      /* v8 ignore next -- clausesReaching draws only from those two maps, and a live clause always carries its commit; the guard keeps the type honest */
      if (commitId === undefined) return [];
      // `clausesReaching` never yields `none`/`follow` (an edge carrying either
      // does not reach a consumer), so the response is always one of the four
      // qualifiers — asserted here rather than re-checked with a dead arm.
      const narrowed = this.narrowedAt(c, table, reach);
      // …and a clause that TRAVELLED a relation says so (`ClauseTravel`): the relation, and the size of the set the pick became —
      // the count is taken here, where the clause is in hand, and nowhere else
      // (`via` rides only the travelled `match` — `clausesReaching` · `travelledTo` — so the clause beside it is one)
      const via = c.via === undefined ? undefined : { path: c.via.path, ...(c.via.label !== undefined ? { label: c.via.label } : {}), rows: c.via.rows, values: (c.clause as MatchClause).values.length };
      return [{ id: commitId, kind: 'reaching-clause' as const, response: c.response as CommitResponse, ...(narrowed !== undefined ? { narrowed } : {}), ...(via !== undefined ? { via } : {}) }];
    });
  }

  /**
   * THE `narrowedFor` AND `travelled` PRODUCER — for every live and remembered
   * clause, what became of it at each consumer it reached: the ones it could
   * not be judged on ({@link SelectionInfo.narrowedFor}) and the ones it
   * TRAVELLED a relation to ({@link SelectionInfo.travelled}), each keyed by
   * the SOURCE address (what `Overview.activeSelections` / `clearedSelections`
   * list) and then by the CONSUMER address. One walk, two maps: a consumer is
   * in one of them or in neither, never both — a travelled clause was judged.
   *
   * WHY it is the SAME judgement `why()` makes, everywhere: each consumer's
   * entry is `narrowedAt(clause, tableFor(consumer), reach)` — the exact call
   * `reachingCommits` makes for the view a `why({kind:'chart'})` asks about —
   * over `clausesFor(consumer)`, the exact list it walks (which answers a
   * travelled clause with `ReachingClause.via`, so the travelled map is that
   * answer grouped, never a second fold), against ONE `tableReachAt()` reading
   * for the whole walk (so two consumers can never be judged against two
   * moments). This walk merely stands at EVERY address on the map
   * (`addressesOf`: each view, each layer under its address — a layer is a
   * consumer gated on its own table) instead of one, and turns the answer
   * inside out: grouped by who SENT the clause, because that is the row the
   * overview lists.
   *
   * It used to take a second reading — `readableColumns`, the engine's own
   * column list `overview()` had awaited for its Sources projection — to close
   * the one gap `why()` could not: a table declared as bare `rows` with no
   * `columns` key is `undeclared` to the definition, and `why()` is genuinely
   * synchronous. That knowledge now lives in ONE place, written at build and
   * at each re-land (`runtime.landedColumns`) and read into `tableReachAt()`
   * itself, so this walk and `why()` judge from the same list — and the
   * mapped-aim exemption that used to live here alone (`narrowedAt`) holds for
   * both. NO engine call is made for this walk: the Sources projection's own
   * per-table read is its own, and the overview asks nothing further.
   *
   * A source with no entry is not in either map at all, so a dashboard whose
   * clauses are judgeable everywhere, over tables no relation joins, leaves
   * every overview row byte-identical.
   */
  private reachedBySource(): { readonly narrowedFor: ReadonlyMap<string, Record<string, NarrowedAt>>; readonly travelled: ReadonlyMap<string, Record<string, TravelledAt>> } & ReachesBySource {
    const reach = this.tableReachAt();
    const narrowedFor = new Map<string, Record<string, NarrowedAt>>();
    const travelled = new Map<string, Record<string, TravelledAt>>();
    const hows: ReachHows = new Map(); // how each clause arrived, for `reaches` (`./reaches.ts`)
    for (const consumer of addressesOf(this.runtime.views.values())) {
      const table = this.tableFor(consumer);
      // the consumer's declared name, by the ONE resolver and the ONE fallback order (`./layers.ts` · labelAt) — absent when none is declared, never invented
      const label = labelAt(this.runtime.views, consumer);
      for (const c of this.clausesFor(consumer)) {
        if (c.via !== undefined) {
          // it travelled: the clause as it arrived and how — `from` stays off the row (the row IS the source's clause)
          const { from: _made, ...via } = c.via;
          const entry = travelled.get(c.from) ?? {};
          entry[consumer] = { clause: c.clause as MatchClause, via, ...(label !== undefined ? { label } : {}) }; // a travelled clause is the `match` (`clausesReaching` · `travelledTo`)
          travelled.set(c.from, entry);
          noteHow(hows, c.from, consumer, 'travelled');
          continue;
        }
        const narrowed = this.narrowedAt(c, table, reach);
        noteHow(hows, c.from, consumer, narrowed === undefined ? 'direct' : 'narrowed');
        if (narrowed === undefined) continue; // judged here — nothing to say
        const entry = narrowedFor.get(c.from) ?? {};
        entry[consumer] = { ...narrowed, ...(label !== undefined ? { label } : {}) };
        narrowedFor.set(c.from, entry);
      }
    }
    const labelOf = (address: string): string | undefined => labelAt(this.runtime.views, address);
    return { narrowedFor, travelled, ...reachesBySource({ consumers: definitionOrder(this.runtime.views, this.runtime.def.encodings), graph: this.currentGraph(), live: this.activeFilters, cleared: this.clearedFilters, hows, labelOf }) };
  }

  /**
   * R3 — every commit that shaped what `viewId` SHOWS, in the order a reader
   * walks them: the clauses reaching it, the bindings on its channels, the
   * arrangements of its own layout scope, the edits of links into it, and the
   * act that COMPUTED each derived column its encoding draws (so "why does this
   * chart look like this" reaches the arithmetic behind the column it plots).
   *
   * The derived-column entries are the one list that may point OFF this branch
   * — a column computed on a path this cursor has left (see `slotForColumn`) —
   * and `why()` drops those as `off-branch` rather than crediting an act this
   * picture never saw.
   */
  private shapingCommits(viewId: string): RelatedCommit[] {
    const out: RelatedCommit[] = [...this.reachingCommits(viewId)];
    for (const commitId of new Set(Object.values(this.activeEncodingCommits.get(viewId) ?? {}))) out.push({ id: commitId, kind: 'binding' });
    for (const [scope, props] of this.activeLayoutCommits) {
      // A layout scope is a free-form string (`dashboard`, `sheet:<viewId>`), so
      // the view's OWN arrangement is the scope that IS its id or ENDS in it.
      // The cockpit's `dashboard` scope is nobody's chart in particular.
      if (scope !== viewId && !scope.endsWith(`:${viewId}`)) continue;
      for (const commitId of new Set(Object.values(props))) out.push({ id: commitId, kind: 'arrangement' });
    }
    for (const [edgeId, decl] of this.activeLinks) {
      if (decl.target !== viewId) continue; // an edge OUT of this view shapes the other end's picture, not this one
      const commitId = this.activeLinkCommits.get(edgeId);
      /* v8 ignore next -- the two link maps are written and cleared together (in `rebuildFold` and in `doLink`), so a live edit always has its commit */
      if (commitId === undefined) continue;
      out.push({ id: commitId, kind: 'link-edit' });
    }
    // the same slot-then-name lookup `why({kind:'column'})` uses — one resolver for "which act made this column", never a second spelling
    for (const column of Object.values(this.viewEncodings(viewId))) {
      const prov = this.whyByColumn.get(this.slotForColumn(column) ?? column);
      if (prov !== undefined) out.push({ id: prov.declaringCommitId, kind: 'derived-column' });
    }
    return out;
  }

  /**
   * `why({kind:'chart'})` — R3: the anchor is the LAST commit on this branch
   * that shaped what the view shows, and every commit that shaped it rides as a
   * related one. Nothing shaped it → `declared-in-def`: the chart looks the way
   * the definition says, which is an honest answer and not a failure — and the
   * miss still NAMES what reached the chart without shaping it (`reachedOnBranch`
   * → `WhyTargetMiss.reached`), absent when nothing did.
   *
   * The kernel tier is deliberately left an honest miss: a chart may draw
   * SEVERAL derived columns, so there is no one anchor key — the arithmetic is
   * reached by asking `why({kind:'column'})` about the column named here.
   */
  private whyChart(target: Extract<WhyTarget, { kind: 'chart' }>, opts: { agentEventLog?: readonly AgentEventFrame[] }): WhyResult {
    if (!this.holdsView(target.viewId)) return this.unknownViewMiss(target);
    const shaping = this.shapingCommits(target.viewId);
    const own = this.activeFilterCommits.get(target.viewId);
    // The view's own brush is DRAWN on the view, so it shapes the picture. It
    // rides as `input-selection` — the existing word for a selection that
    // formed an input — rather than a sixth kind saying the same thing.
    const inputSelectionCommitIds = own === undefined ? [] : [own];
    // "the LAST commit that shaped it" is a POSITION on this branch: the newest
    // candidate by its place root→cursor. A derived-column act is deliberately
    // not a candidate — it made a column, it did not shape this picture, and it
    // may not even be on this branch.
    const position = new Map(this.branchPath(this._cursor).map((r, i) => [r.id, i] as const));
    let anchorId: string | undefined;
    let newest = -1;
    // …and a NARROWED reaching clause is not a candidate either: it reached this view and said nothing about its rows (`reachingCommits`), so naming it the commit that shaped the picture would be a false credit. It still rides in the answer, marked.
    for (const id of [...shaping.filter((c) => c.kind !== 'derived-column' && c.narrowed === undefined).map((c) => c.id), ...inputSelectionCommitIds]) {
      // every candidate came from the fold of THIS branch path, so it has a place on it
      const at = position.get(id)!;
      if (at > newest) {
        newest = at;
        anchorId = id;
      }
    }
    if (anchorId === undefined) {
      // A MISS NAMES WHAT REACHED IT (`WhyTargetMiss.reached`): the picture is the
      // definition's, and the reader is still told about the narrowed clause and
      // the derived-column act that reached this chart without shaping it. The
      // key is absent when nothing did, so an untouched chart's answer is
      // byte-identical to before the field existed.
      const reached = this.reachedOnBranch(shaping);
      return { ok: false, missing: 'declared-in-def', target, ...(reached.length > 0 ? { reached } : {}) };
    }
    const landing = this.recordAt(anchorId)!; // the anchor came off this branch path, so the log holds it
    // the derived-column acts are the one list that may stand LATER than the
    // anchor on this very lineage, so the path admits its tail — see `lineageTail`
    const path = [...this.branchPath(landing.id), ...this.lineageTail(landing.id, shaping)];
    // the anchor is reported ONCE (one row per commit), so when it is itself a
    // reaching clause its qualifiers travel on the anchor row — see
    // `WhySources.declaringResponse` and, for a clause that travelled a
    // relation, `declaringVia`
    const anchor = shaping.find((c) => c.id === anchorId && c.kind === 'reaching-clause');
    return why(target, {
      vizRecords: path,
      // never admitted — only so a dropped id can say "another branch" instead of the untrue "the log does not hold it"
      commitsElsewhere: commitsElsewhereThan(this.log.records, path),
      declaringCommitId: landing.id,
      ...(anchor?.response !== undefined ? { declaringResponse: anchor.response } : {}),
      ...(anchor?.via !== undefined ? { declaringVia: anchor.via } : {}),
      inputSelectionCommitIds,
      relatedCommits: shaping,
      ...(landing.correlationId !== undefined ? { correlationId: landing.correlationId } : {}),
      ...(opts.agentEventLog ? { agentEventLog: opts.agentEventLog } : {}),
    });
  }

  // ── ledgers ────────────────────────────────────────────────────────────────
  gaps(): readonly GapRow[] {
    return this.gapLedger.rows();
  }

  /**
   * The online-FDR audit trail. DETACHED by COPYING: `_ledger` is a list the
   * session still appends to, so a reader must not be handed the array itself
   * (it used to be — `ledger()` returned `this._ledger`, which a caller could
   * push a fabricated discovery onto). Cold enough that a copy per call is the
   * right trade.
   */
  ledger(): readonly FdrStep[] {
    return Object.freeze([...this._ledger]);
  }

  /** The commits, scoped as the caller asks — see {@link InteractionSession.commits}. The whole log is already a frozen array of frozen records; a path is a fresh array over the same records. */
  commits(scope: 'path' | 'anywhere'): readonly CommitRecord[] {
    return scope === 'anywhere' ? this.log.records : Object.freeze(this.branchPath(this._cursor));
  }

  /** The wire's view of the bookmarks: `id` = the bookmark's own id (what a note links, and what a badge keys on), `label` = the name, `commitId` and `at` = the bookmarked moment, `ts` = that commit's position in the log — one truth, the bookmark store. */
  bookmarkViews(): readonly BookmarkView[] {
    const position = new Map(this.log.records.map((r, i) => [r.id, i] as const));
    // The store's record, projected — including the CREATION stamp (`by`, and `at` under the name
    // `madeAt`, which the view already spends on the commit a bookmark names). `restoreBookmarks`
    // requires both, so a wire that dropped them left every consumer of this projection to stamp a
    // provenance it could not vouch for: a projection that discards a fact the store holds and a
    // consumer needs is a door discarding its own answer (`../../ui/src/adapter/README.md`, law 3).
    return this.bookmarks().map((t) =>
      Object.freeze({ id: t.id, label: t.name, commitId: t.commitId, at: t.commitId, ts: position.get(t.commitId) ?? -1, by: t.by, madeAt: t.at }),
    );
  }

  // ── the whats_here projection ────────────────────────────────────────────────
  overview(options?: OverviewOptions): Promise<Overview> { return this.buildOverview(options); }

  [pathEventOverview](actors: boolean, includePaths: boolean, authorized: () => boolean) {
    return capturePathEventOverview(() => this.refs, refs => listSessionPaths(refs, this.log.records, id => this.branchPath(id), {}),
      readPaths => this.buildOverview({ selectionActors: actors, rowCounts: true, selectionCounts: true }, readPaths), includePaths, authorized, () => !pathMoveInProgress(this));
  }

  [viewActsNow](): readonly ViewActsNow[] {
    return [...this.runtime.views.values()].map((view) => {
      const frame = this.frameOf(view.viewId); // where its gestures land, the act door's own answer
      return { viewId: view.viewId, ...this.voiceFacts(this.probeCapability(view.viewId), view.picture !== undefined), ...(frame === undefined ? {} : { frame }) };
    });
  }

  /** What a view offers to be acted on, the one answer `overview().views` and `viewActsNow` give. */
  private voiceFacts(cap: ReturnType<InteractionSessionImpl['probeCapability']>, picture: boolean): { selectionKinds: EmissionKind[]; canProbe: boolean } {
    return {
      // the same voice the act door and the offers use — never a second answer to "what can this view emit"
      selectionKinds: voiceOf(cap, { picture }).filter((k): k is EmissionKind => k !== ENCODING_KIND),
      canProbe: !picture && (cap?.canProbe ?? true),
    };
  }

  private buildOverview(options?: OverviewOptions): Promise<Overview>;
  private buildOverview(options: OverviewOptions, readPaths: () => PathsState | undefined): Promise<OverviewProjection>;
  private async buildOverview(options?: OverviewOptions, readPaths?: () => PathsState | undefined): Promise<OverviewProjection> {
    await this.retravelStale(); // a set the rows moved from under is folded again here, where an engine can be asked — before any row below reads it
    const notJudged = this.position.notJudgedHere(); // the tables the counts read whose rows here are not the commit's (`./positionRows.ts`)
    const unreadDefault = notJudged.find((n) => n.table === this.defaultTable);
    // a layer's clause on another table is that table's, not this count's; over data replaced since this position, no count (`null`, never 0)
    const selCount = unreadDefault !== undefined ? null : await this.selectedCount(this.defaultTable, await this.clausesOn(this.defaultTable));

    // columns per table (schema only — VALUES never ride here; Q8). LIVE, from
    // the engine: this is the Sources projection, a READ of what each table has
    // now (a dropped connection is a fact of the read), never the build-time
    // landing `reachedBySource` judges from.
    const columns: Record<string, ColumnFacet[]> = {};
    const colNamesByTable = new Map<string, Set<string>>();
    for (const table of this.tablesAt()) {
      const cols = await this.effectiveColumnsOf(table); // branch-scoped: hides columns off the cursor's branch
      if ('rejected' in cols) {
        columns[table] = [];
        colNamesByTable.set(table, new Set());
      } else {
        // The encoding plane's facets: type + declared role/scale/label, and
        // the absence column's vocabulary — so an agent reading `whats_here`
        // knows "unavailable" is a kind of silence, not a category like any
        // other. Names + words, never values.
        columns[table] = this.runtime.encoding.facetsOf(table, cols);
        colNamesByTable.set(table, new Set(cols.map((c) => c.name)));
      }
    }
    const defaultCols = colNamesByTable.get(this.defaultTable) ?? new Set<string>();
    // the facets every VIEW-level judgement is made against — a view declares no table of its own,
    // so the plane, the prose and the encoding links all read the default table's columns. Read once:
    // a layer's are its own (`layerInfosAt`), and this is the world its `others` are judged in.
    const defaultFacets = columns[this.defaultTable] ?? [];
    const checks = await this.claimChecksHere(); // every ref of a record that carries a claim, read at its own position
    // `views[].rowCount` only when the caller asks (`./rowCount.ts`): without it the overview asks the engine nothing more and awaits nothing more
    const counting = options?.rowCounts === true ? this.rowCounts.rowCountsHere(this.runtime.views.keys(), this.countReads) : undefined; // a promise only where a filter reaches
    const rowCounts = counting === undefined ? NO_ROW_COUNTS : await counting;
    // `activeSelections[].keeps` only when the caller asks (`./selectionKeeps.ts`): each live selection's own count, of its table's rows
    const keeps = options?.selectionCounts === true ? await keepsOf(this.activeFilters, this.keepsPort) : undefined;

    const findings = findingsByView(this.branchPath(this._cursor));
    const views = [...this.runtime.views.values()].map((view) => {
      const annotations = [...(findings.get(view.viewId) ?? [])];
      for (const [address, layer] of layerAddressesOf(view)) {
        for (const finding of findings.get(address) ?? []) annotations.push({ ...finding, layerId: layer.layerId });
      }
      const cap = this.probeCapability(view.viewId);
      const picture = view.picture !== undefined; // a picture makes no selection (`../def/pictures.ts`): an empty voice, said in words
      const silent = this.silenceOf(cap, picture);
      return {
        viewId: view.viewId,
        actor: view.meta.actor,
        ...(view.meta.label !== undefined ? { label: view.meta.label } : {}),
        ...(view.meta.does !== undefined ? { does: view.meta.does } : {}),
        // the kind the definition declares, verbatim; absent with no encoding — never guessed from the channels
        ...(view.encoding !== undefined ? { chartKind: view.encoding.chartKind } : {}),
        ...this.voiceFacts(cap, picture),
        // OMIT-NEVER-DENY: the library knows a view is outside the grammar, so it SAYS so
        ...(silent !== undefined ? { silent } : {}),
        mounted: this.adapters.has(view.viewId),
        ...(rowCounts.has(view.viewId) ? { rowCount: rowCounts.get(view.viewId)! } : {}), // rows this chart keeps under the filters that reach it
        // The `reencode` fold (SPEC Q6 8th verb), branch-scoped at the cursor —
        // empty for a view with no declared encoding surface.
        encodings: this.viewEncodings(view.viewId),
        // The encoding plane: per channel, every column judged as if bound
        // there now, with the sentence for each refusal (the picker greys with
        // it; the agent's whats_here projects it to the names that fit).
        ...(view.encoding !== undefined
          ? {
              // NOT a frame's: a view that reads no rows of its own (`frameOf`) has
              // nothing to judge against the default table — it draws none of it — and
              // judging it there is what used to offer a frame the wrong table's columns.
              // Its LAYERS carry the verdicts instead, each against the table it reads.
              ...(this.frameOf(view.viewId) === undefined ? { fits: this.fitsOfView(view.viewId, view.encoding, defaultFacets) } : {}),
              // encoding links: what the view SHOWS — own bindings with followed channels laid over, refusals named
              effective: this.effectiveEncodings(defaultFacets).get(view.viewId)!,
            }
          : {}),
        // the prose plane: every slot at the cursor, its staleness judged against what is on screen
        prose: this.proseOf(view.viewId, defaultFacets, undefined, checks),
        proposals: this.proposalsOf(view.viewId),
        // the layers, projected from the MAP with the plane's verdicts per layer: absent on a view that declares none (byte-identical to before layers existed)
        ...(view.layers !== undefined ? { layers: this.layerInfosAt(view, columns, defaultFacets) } : {}),
        ...(view.encoding?.facet !== undefined ? { facet: view.encoding.facet } : {}),
        // the FRAME, projected verbatim off the view's encoding: words, never numbers — a host folds
        // them into domains with `frameDomains` over rows it reads at the same cursor (src/def/README.md, "The frame")
        ...(view.encoding?.frame !== undefined ? { frame: view.encoding.frame } : {}),
        // the NOTES, projected verbatim off the view's encoding, the way the frame is: the host hands them to
        // the renderer on `RenderState.notes`, so a def's notes reach every host with no hand wiring (src/def/notes.ts)
        ...(view.encoding?.notes !== undefined ? { notes: view.encoding.notes } : {}),
        ...(annotations.length ? { annotations } : {}),
        // the WINDOW: the one layout fold, projected against the columns the view holds now (`./viewWindow.ts`); absent when none is set
        ...windowOfView(this.activeLayouts.get(windowScope(view.viewId))?.[WINDOW_FIELD], this.windowContextOf(view.viewId, defaultFacets)),
        // the SORT: the same fold, projected against the view's table now (`./viewSort.ts`); absent when the rows are in the table's own order
        ...sortOfView(this.activeLayouts.get(sortScope(view.viewId))?.[SORT_FIELD], this.sortContextOf(view.viewId, defaultFacets)),
      };
    });
    // ONE ENTRY PER ADDRESS, in map order (`./layers.ts` · `addressesOf`): each
    // view under its id, then each of its layers under `viewId~layerId`. The
    // encoding fold is keyed by address and a layer's declared `initial` seeds
    // it, so the flattened lookups carry a layer's axes beside a view's — which
    // is what lets a host draw a layer from the same map it draws a view from.
    // A def with no layers gets exactly the rows it always did.
    const projected = new Map(views.map((v) => [v.viewId, v] as const));
    const encodings: Record<string, Readonly<Record<string, string>>> = {};
    const effectiveEncodings: Record<string, Readonly<Record<string, string>>> = {};
    for (const address of addressesOf(this.runtime.views.values())) {
      encodings[address] = this.viewEncodings(address);
      // a LAYER follows no encoding edge — an edge reaches a VIEW (`../links/materialize.ts`) —
      // so what a layer shows is what it declares, and its two entries are the same map
      effectiveEncodings[address] = projected.get(address)?.effective?.bindings ?? encodings[address];
    }
    const encodingPolicy = { onInvalid: this.runtime.encoding.rules.onInvalid ?? 'refuse', ruleScope: this.runtime.encoding.rules.ruleScope ?? ('dashboard' as const) };

    // where each clause filtered nothing, and where it travelled a relation, by consumer — ONE walk for both lists and
    // both keys (`reachedBySource`), from the same reading `why()` judges by (no engine in it), attached by source
    // address and only when non-empty, so a judgeable-everywhere dashboard's rows do not move
    const reached = this.reachedBySource();
    const reachedFragment = (viewId: string): { readonly narrowedFor?: Readonly<Record<string, NarrowedAt>>; readonly travelled?: Readonly<Record<string, TravelledAt>> } & ReachesFragment => {
      const narrowedFor = reached.narrowedFor.get(viewId);
      const travelled = reached.travelled.get(viewId);
      const [reaches, released] = [reached.reaches.get(viewId), reached.released.get(viewId)]; // which charts its links reach (`./reaches.ts`); only a cleared source has `released`
      return { ...(narrowedFor === undefined ? {} : { narrowedFor }), ...(travelled === undefined ? {} : { travelled }), ...(reaches === undefined ? {} : { reaches }), ...(released === undefined ? {} : { released }) };
    };
    const selectionActors = options?.selectionActors === true;
    const activeSelections = [...this.activeFilters.entries()].map(([viewId, clause]) => {
      // The fold stores the landing id alongside every active clause.
      const commitId = this.activeFilterCommits.get(viewId)!;
      const landing = selectionActors ? recordById(this.log, commitId) : undefined;
      return {
        ...selectionInfoOf(viewId, clause, commitId, this.liveQuestionOf(viewId)),
        ...reachedFragment(viewId),
        ...keepsFragment(keeps, viewId, clause),
        ...(landing === undefined ? {} : { requestedBy: landing.cause.requestedBy, computedBy: landing.cause.computedBy }),
        // who approved the landing commit, as the host stated it: only when that commit holds an approval
        ...(landing?.approval === undefined ? {} : { approvedBy: landing.approval.by }),
      };
    });
    const offers = this.offersNow();
    const asOf = this.offerStamp();
    // layer 4 `onClear`: what each cleared view LAST selected, for the edges whose policy keeps it in force — and,
    // for a `leave` edge, where that remembered clause filters nothing or travelled (the same walk; `clausesReaching` lists it)
    const clearedSelections = [...this.clearedFilters.entries()].map(([viewId, { clause, clearedBy }]) => {
      const clearedByActor = selectionActors ? recordById(this.log, clearedBy)?.cause.requestedBy : undefined;
      return {
        ...selectionInfoOf(viewId, clause), clearedBy, ...reachedFragment(viewId),
        ...(clearedByActor === undefined ? {} : { clearedByActor }),
      };
    });

    const analyses = this.analysisIds().map((id) => {
      const a = this.analysis(id)!;
      const inputCols = a.def.inputs.map((b) => b.column);
      const missing = inputCols.filter((c) => !defaultCols.has(c));
      const minPoints = a.def.honesty?.minPoints;
      let ready = true;
      let blockedBy: GapCode | undefined;
      let guardNotJudged: AnalysisReadiness['guardNotJudged'];
      if (missing.length > 0) {
        ready = false;
        blockedBy = 'needs-column';
      } else if (a.def.produces !== 'columns' && minPoints !== undefined && selCount === null) {
        ready = false; // a count that could not be read never passes a minimum: not judged, and why
        guardNotJudged = unreadDefault?.reason ?? 'count-refused';
      } else if (a.def.produces !== 'columns' && minPoints !== undefined && selCount !== null && selCount < minPoints) {
        ready = false;
        blockedBy = 'guard-failed';
      }
      return {
        id,
        kind: a.kind,
        produces: a.def.produces,
        ready,
        ...(blockedBy ? { blockedBy } : {}),
        ...(guardNotJudged !== undefined ? { guardNotJudged } : {}),
        ...(missing.length > 0 ? { missingColumns: missing } : {}),
        ...(minPoints !== undefined ? { minPoints } : {}),
        ...(selCount !== null ? { selectedRows: selCount } : {}), // absent = not judged, never a fabricated 0
      };
    });

    const discoveries = this._ledger.filter((s) => s.reject).length;
    const wealth = this._ledger.length ? this._ledger[this._ledger.length - 1]!.wealthAfter : this.initialWealth;

    // ── the two-truths inputs (Phase A): cursor-local vs global (below in `fdr`) ──
    const cursorPath = this.branchPath(this._cursor);
    const cursorTests = cursorPath.filter(isTestAnalogCommit).length;
    const time: TimeState = {
      cursor: this._cursor,
      head: this._head,
      branches: this.branches().length,
      bookmarks: this.bookmarks().length,
      cursorTests,
      viewingPast: this._cursor !== this._head,
      ...(notJudged.length > 0 ? { notJudged } : {}),
    };

    const paths = readPaths ? readPaths() : projectPaths(this.refs, () => this.paths(), () => this.refs.events());

    // RP-3: the agent-authored charts + ledger status (token-lean — the SPEC
    // itself never rides whats_here; the host reads it via `session.charts()`).
    // Each carries the MOMENT it was proposed at, and whether that moment is on
    // the path you are standing on. `charts` is session-local on purpose (a
    // proposal spends ledger budget when it is made, so hiding it while the
    // ledger goes on charging would be the worse lie — README law 5), which is
    // exactly why it must SAY when it is not a claim about now.
    const onCursorPath = new Set(cursorPath.map((r) => r.id));
    const charts: ChartInfo[] = this.charts().map((c) => ({
      chartId: c.chartId,
      viewId: c.viewId,
      claim: c.claim,
      authoredBy: c.authoredBy,
      ledgered: true,
      ledgerStep: c.ledgerStep,
      commitId: c.commitId,
      onPath: onCursorPath.has(c.commitId),
    }));

    return {
      defaultTable: this.defaultTable,
      links: applyLinkOverrides(this.runtime.links, this.activeLinks),
      rules: describeRules(this.runtime.encoding.rules),
      encodingPolicy,
      views,
      // the prose plane's one non-view subject: the cockpit's own words (its caption = the summary of what it shows now)
      dashboard: { prose: this.proseOf(DASHBOARD_PROSE_ID, defaultFacets, undefined, checks), proposals: this.proposalsOf(DASHBOARD_PROSE_ID) },
      // the notes on the dashboard (the Text tool): every note subject with words at the cursor, in the order they were first written
      notes: this.notesInfo(defaultFacets, checks),
      saved: this.saved(),
      bookmarks: this.bookmarks(),
      activeSelections,
      // the live selections in the shape a prose basis states them (`basis.filters`) — an agent copies this verbatim
      filters: this.filtersNow(),
      clearedSelections,
      offers,
      asOf,
      // the one runtime record that MOVES (a refresh replaces a table's entry):
      // a frozen COPY, so a reader never holds the object the dashboard is
      // still writing. `keys`, `engines` and the link graph beside it are
      // build-time constants and are frozen once, at build.
      sources: deepFreeze({ ...this.runtime.sources }),
      // …and the declared RESOURCES the same way — FACTS (format, via, locator, version,
      // retrieval time, SIZE) and never the payload. ABSENT when the def declares none, so a
      // def without resources projects an overview byte-identical to one from before they existed
      ...(Object.keys(this.runtime.resources).length > 0 ? { resources: deepFreeze({ ...this.runtime.resources }) } : {}),
      keys: this.runtime.keys,
      // the Sources tab's rows: every declared table as the def states it, and the data journal beside the log
      tables: this.effectiveTablesOf(),
      // WHY: the `keys` precedent — the MAP's edges between tables were resolved and frozen once at build,
      // so they are handed back by reference: projected, never re-derived. Beside them, the edge each
      // derived table visible HERE minted back to its parent — an act's edge, on the act's own branch.
      relations: this.relationsAt(),
      journal: Object.freeze(this.runtime.journal.slice(-JOURNAL_TAIL)), // fresh list; each entry was frozen when it was written
      journalTotal: this.runtime.journal.length,
      selectedRowCount: selCount,
      analyses,
      fdr: {
        procedure: this.runtime.fdrProcedure,
        alpha: this.runtime.fdrAlpha,
        tests: this._ledger.length,
        discoveries,
        wealth,
        ledger: this.ledger(),
      },
      columns,
      encodings,
      effectiveEncodings,
      // LY-1: the layout fold (scope → prop → value), branch-scoped at the
      // cursor like `encodings` — cloned so a caller can never mutate the fold.
      // a view's window and sort are served typed, on the view (`views[].window`, `views[].sort`), never also as raw layout strings
      layouts: this.layoutsServed(),
      gaps: this.gapLedger.size,
      currentView: this._currentView,
      engines: this.runtime.engines,
      time,
      paths,
      charts,
    };
  }
}

/** Construct a live session over a resolved dashboard runtime. Called by `buildDashboard`. */
export function createInteractionSession(runtime: DashboardRuntime, opts?: SessionOptions): InteractionSession {
  return new InteractionSessionImpl(runtime, opts);
}
