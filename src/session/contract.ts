import type { Actor, Cause } from '../cause/index.js';
import { CauseSelectionSession, type AgentCallIdentity, type CommitRecord, type StatedApproval } from '../log/index.js';
import type { SavedRowsResult } from './savedRows.js';
import type { MomentRowsResult } from './momentRows.js';
import type { FdrStep } from '../fdr/index.js';
import type { Row } from '../data/index.js';
import type { AnalysisSlot, RestorableSaved, RestorableBookmark, RestoreResult, SavedSelection, Bookmark } from '../def/types.js';
import { GapLedger } from './gapLedger.js';
import type { AgentEventFrame, WhyResult, WhyTarget } from '../why/index.js';
import type {
  AdoptPathResult,
  AnalysisCommit,
  ArchivePathResult,
  BranchInfo,
  BringOverResult,
  ChartView,
  BookmarkView,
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
  DispatchOptions,
  RefusalGap,
  GapRow,
  NewPathResult,
  Overview,
  OverviewOptions,
  PathInfo,
  PathsListOptions,
  ProposeChartInput,
  ProposeChartResult,
  RenamePathResult,
  ReplayResult,
  RestorePathResult,
  SeekResult,
  SwitchPathResult,
  ViewAdapter,
  ReachingClause,
  ViewQuery,
  ViewQueryResult,
  SaveSelectionSource,
  SaveSelectionResult,
  ApplySavedOptions,
  ApplySavedResult,
  BookmarkResult,
} from './types.js';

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
