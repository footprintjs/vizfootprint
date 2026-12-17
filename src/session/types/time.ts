import type { Actor } from '../../cause/index.js';
import type { DataReason } from '../positionRows.js';
import type { GapRow } from './gaps.js';

/**
 * A bookmark as the WIRE carries it — a view of a {@link Bookmark} record:
 * `label` is the bookmark's name, `commitId` and `at` are both the bookmarked
 * commit (the moment), `ts` its position in the log. Never derived from the
 * log: the one producer is `bookmarkViews()`, over the session's own store.
 * Present mode orders and seeks by `at`.
 */
export interface BookmarkView {
  /** The bookmark's own id (`b1`, `b2`, …) — what a note's words link and what a badge keys on, so a rename moves nothing. */
  readonly id: string;
  readonly label: string;
  /** The bookmarked commit. */
  readonly commitId: string;
  /**
   * The moment the bookmark names — the same commit as `commitId`. A place in
   * the HISTORY: a commit id, never a time. The clock time is
   * {@link BookmarkView.madeAt}, and the two are named apart on purpose,
   * because the store spells this one `commitId` and calls the clock time `at`.
   */
  readonly at: string;
  /** The named commit's index in the log (ordering) — or `-1` when this log does not hold the named commit (a bookmark restored from another log). */
  readonly ts: number;
  /** Who made the bookmark — the CREATOR, exactly as the store holds it (a rename records `editedBy` instead, and never moves this). */
  readonly by: Actor;
  /**
   * When it was made, ISO — the store's own creation stamp (`Bookmark.at`),
   * carried under a name that cannot be read as the moment it NAMES. A rename
   * records `editedAt` beside it and never moves this, which is why a list
   * ordered by it does not reorder under a rename.
   */
  readonly madeAt: string;
}

/**
 * One divergent lineage in the append-only branch DAG (R8), identified by its
 * TIP — the leaf commit that terminates it. Branches are never stored; they are
 * DERIVED from the parent-pointer topology (a commit with no children is a tip).
 * Old branches stay intact and replayable; a branch-on-act only ever adds a new
 * sibling leaf, it never rewrites or removes an existing lineage.
 */
export interface BranchInfo {
  /** The leaf commit id that terminates this lineage. */
  readonly tip: string;
  /** Commits from the root down to (and including) the tip. */
  readonly length: number;
  /** The principal that authored the tip commit (for badging in a branch map). */
  readonly actor: Actor;
  /** True iff this is the ACTIVE branch (its tip === the current branch head). */
  readonly active: boolean;
}

/**
 * The time-travel position (Phase A): a read-only CURSOR distinct from the
 * active branch HEAD. `seek()`/`fork` move the cursor and rebuild the resolved
 * fold there; the head only moves when an act LANDS a commit (a branch-on-act
 * from a past cursor makes the new sibling lineage active). Rendered by the
 * dashboard's two-truths ledger and time-travel bar (Phase B).
 */
export interface TimeState {
  /** The read-only cursor — the root of the fold and the parent the next act commits from. */
  readonly cursor: string | null;
  /** The active branch head — the tip of the lineage linear commits extend. */
  readonly head: string | null;
  /** Number of divergent lineages (leaves) currently in the log. */
  readonly branches: number;
  /** Number of named bookmarks. */
  readonly bookmarks: number;
  /**
   * Test-analog commits visible on the cursor's branch path — the CURSOR-LOCAL
   * truth ("tests visible at this point on this branch"). The GLOBAL truth (all
   * tests across all branches, monotone, never refunded) lives in {@link FdrSummary}.
   */
  readonly cursorTests: number;
  /** True iff the cursor is behind the active head (you are viewing the past). */
  readonly viewingPast: boolean;
  /**
   * The tables the overview's counts read — the default table, each view's own
   * table, and the source table of every filter that travelled a relation into
   * a view — whose rows at this position are not the rows its commit saw, one
   * entry each, with why (`../positionRows.ts`): replaced since
   * (`data-replaced`), or the commit names no version for a table that has one
   * (`version-unknown`, every second table of a log recorded before every
   * table was stamped), or either version uses the 3.x check
   * (`version-incomparable`). A count that reads a listed table is not judged: that
   * view's `rowCount` is absent; when the default table is listed,
   * `selectedRowCount` is `null`, `analyses[].selectedRows` is absent and a
   * `minPoints` analysis is not ready. Behind the head only; absent when every
   * table they read can be read. Not covered: `compare`, `findInView`,
   * `selectedRows()`.
   */
  readonly notJudged?: readonly NotJudged[];
}

/**
 * One table whose rows at a position are not the rows that position's commit
 * saw, in the claim reader's words: `data-replaced` (the commit names the data
 * version it was true of, and the table holds another now) or
 * `version-unknown` (the commit names none, and the table has one), or
 * `version-incomparable` (either version uses the earlier 3.x check).
 */
export interface NotJudged {
  readonly table: string;
  /** A 3.x source version on either side gives version-incomparable. */
  readonly reason: DataReason;
}

/** The result of a `seek(commitId)` navigation — read-only, never a mutation. */
export type SeekResult =
  | { readonly ok: true; readonly cursor: string }
  | { readonly ok: false; readonly gap: GapRow };
