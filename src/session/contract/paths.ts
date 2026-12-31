import { CauseSelectionSession, type AgentCallIdentity, type CommitRecord, type StatedApproval } from '../../log/index.js';
import type { Actor } from '../../cause/index.js';
import type {
  SeekResult, ReplayResult, BranchInfo, PathsListOptions, PathInfo, SwitchPathResult,
  RenamePathResult, NewPathResult, CompareResult, BringOverResult, ArchivePathResult,
  RestorePathResult, DiscardResult, AdoptPathResult,
} from '../types.js';

/** The public session surface (family-symmetric with hcifootprint's Session). */
export interface SessionPaths {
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
   *
   * An analysis runs again here as that step ran it, over the table it read.
   * It declares nothing (`AnalysisAct.declares`), and stays whose it was (`AnalysisAct.declaredBy`).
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
   *
   * With an `approval` it stops at the first step that does not land here, for
   * whatever reason, and after a calculation that landed without all of its
   * columns or its table: the approver was shown the steps in their order, and a
   * later one can rest on that one. The rest is reported as not sent.
   */
  adoptPath(name: string, opts?: { as?: Actor; agentCall?: AgentCallIdentity; correlationId?: string; approval?: StatedApproval }): Promise<AdoptPathResult>;

}
