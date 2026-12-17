import type { SavedSelection, RestorableSaved, RestoreResult, Bookmark, RestorableBookmark } from '../../def/types.js';
import type {
  SaveSelectionSource, SaveSelectionResult, ApplySavedOptions, ApplySavedResult,
  BookmarkResult, OverviewOptions, Overview,
} from '../types.js';
import type { Actor, Cause } from '../../cause/index.js';
import type { SavedRowsResult } from '../savedRows.js';
import type { MomentRowsResult } from '../momentRows.js';

export interface SessionBookmarks {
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
