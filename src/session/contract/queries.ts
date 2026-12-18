import type { CommitRecord } from '../../log/index.js';
import type {
  GapRow, BookmarkView, ReachingClause, ViewQuery, ViewQueryResult, FindQuery,
  FindInViewResult, MarkQuery, MarkCountResult, RowsQuery, RowsCountResult,
} from '../types.js';
import { GapLedger } from '../gapLedger.js';
import type { FdrStep } from '../../fdr/index.js';
import type { Row } from '../../data/index.js';

export interface SessionQueries {
  /**
   * Schedule a fresh read after a session write or a shared dashboard change.
   * Notifications carry no data, can be batched, and stop on unsubscribe.
   * The unsubscribe function's optional `ready()` is false while replay visits
   * temporary positions. Read on the next notification in that case.
   * Optional for compatibility with earlier session adapters.
   */
  onSessionChange?(listener: () => void): (() => void) & { ready?(): boolean };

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

}
