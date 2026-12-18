import type { RejectionReason, Row, SortSpec } from '../../data/index.js';
import type { NearestView, NearestColumn } from './gaps.js';
import type { NotJudged } from './time.js';
import type { ReachingClause } from './clauses.js';

/**
 * One window of rows: the table, whose eyes (a view: its own clause excluded,
 * link responses applied — or none: the whole-dashboard truth, every live
 * clause), which columns, in what order, and where the window starts.
 */
export interface ViewQuery {
  /**
   * Default: the dashboard's default table — or, when `viewId` is a LAYER
   * address, that layer's own table. A `table` that disagrees with the layer's
   * is refused (`table-mismatch`), never silently served: the address is
   * resolved in one place, and one place only.
   */
  readonly table?: string;
  /**
   * WHOSE EYES. A viewId = what reaches that consumer through the link graph.
   * Absent = every live clause filters (what `Overview.selectedRowCount`
   * counts — the whole-dashboard truth). `null` = **no clause at all**: the
   * table as it stands at the cursor, which is the window an axis is FIXED to
   * (`ChannelResolution.basis: 'table'` — a filter elsewhere repaints the
   * marks and leaves the axis where it was).
   *
   * Three states, three meanings, exactly like a `PointClause.value` (a value,
   * `null`, absent) — and for the same reason: "nobody's clause" and "everybody's
   * clause" are two different questions, and neither is the other's default.
   *
   * The third state is THIS query's alone. A `FindQuery` takes a viewId or none
   * (a find moves where a person stands inside a window; there is no window to
   * fix), and neither does the sheet's `SheetWindowRequest`, which is what the
   * HTTP door serialises — so no `null` can reach a wire as the string
   * `"null"`. The frame door that needs it is in-process.
   */
  readonly viewId?: string | null;
  /** Default: the columns visible at the cursor. A declared row key is always projected — identity rides every window. */
  readonly columns?: readonly string[];
  readonly sort?: readonly SortSpec[];
  /** Default `VIEW_QUERY_DEFAULT_LIMIT` — a window is a window; ask for a larger one explicitly. */
  readonly limit?: number;
  /** Default 0. Past the last match answers no rows and the honest count. */
  readonly offset?: number;
}

/**
 * Why a window was refused — a code to branch on beside the sentence. `engine`
 * carries the provider's own reason. `frame`: the address reads no rows itself
 * — a layered view with no view-level binding (`LinkView.frame`, law 6a of
 * `../../def/README.md`) — so a window is read under one of its layers, which the
 * sentence names; the emission door refuses a gesture there in the same words.
 */
export type ViewQueryRefusal = 'unknown-table' | 'unknown-view' | 'table-mismatch' | 'unsupported-sort' | 'no-columns' | 'version-moved' | 'engine' | 'frame';

export type ViewQueryResult =
  | {
      readonly ok: true;
      /** The columns each row carries, in order — the projection asked for, plus the declared key when it was left out. */
      readonly columns: readonly string[];
      readonly rows: readonly Row[];
      /** Parallel to `rows`: the declared key's value, or `<version>#<source index>` on a positional table. */
      readonly rowIds: readonly string[];
      /** True when the table declares no row key — a row id is then a within-version position, never an identity across refreshes. */
      readonly positional: boolean;
      /** The declared row key's column, when the table has one — the column a grid freezes and a row click selects on. Absent on a positional table. */
      readonly key?: string;
      readonly count: number;
      readonly start: number;
      /** The table's data version the window was read at (null for an inline table that has none) — read beside the rows, and re-checked after them. */
      readonly version: string | null;
      /** The cursor commit the window was read at — a late answer can be dropped when the cursor has moved on. */
      readonly cursor: string | null;
      /** Every clause that reached the consumer, with its response — only `filter` ones restricted the rows. Clauses are ANDed: the sheet is intersect-only. */
      readonly clauses: readonly ReachingClause[];
      /**
       * Behind the head, each table this window reads (its own, and the source table of every filter that travelled a
       * relation into it) whose rows at the cursor are not the rows the commit saw, with why: the rows here are then
       * today's rows under that position's clauses. Absent otherwise. A table a commit holds no stamp for (a log
       * recorded before every table was stamped) is `version-unknown`.
       */
      readonly notJudged?: readonly NotJudged[];
    }
  | { readonly ok: false; readonly reason: ViewQueryRefusal; readonly engineReason?: RejectionReason; readonly rejected: string };

/**
 * ONE MARK OF ONE VIEW, COUNTED — what a pointer at a mark (a hover) reads:
 * the rows whose `field` holds `value`, under the clauses that reach the view
 * (the window's "whose eyes", its own clause excluded), of the rows the view
 * keeps under those clauses. A read: nothing lands, and no gap is filed.
 */
export interface MarkQuery {
  /** The view (or `viewId~layerId` layer address) the mark is on. */
  readonly viewId: string;
  readonly field: string;
  /** The mark's value: a text, a finite number or a boolean, compared as a match of this one value. */
  readonly value: string | number | boolean;
}

/**
 * Why a mark was not counted — the window door's codes, and four of its own: `bad-query` (not a plain object of
 * plain data), `not-a-value` (a value that is not a text, a finite number or a boolean), `unknown-field` (no such
 * column, with `nearest`) and `unaddressable-value` (a value of a kind the column cannot hold, in the words a select
 * of it is refused in). `unknown-view` carries `nearest` too.
 */
export type MarkCountRefusal = ViewQueryRefusal | 'bad-query' | 'not-a-value' | 'unknown-field' | 'unaddressable-value';

/**
 * The count of one mark, or why there is none: `notJudged` behind the head over
 * rows that are not the rows the position saw (as a window says it), or
 * `count-refused` when the engine could not count. A refusal is a value, never
 * a throw, and files nothing.
 */
export type MarkCountResult =
  | { readonly ok: true; readonly viewId: string; readonly table: string; readonly rows: number; readonly of: number }
  | { readonly ok: true; readonly viewId: string; readonly table: string; readonly notJudged: readonly NotJudged[] | 'count-refused' }
  | { readonly ok: false; readonly reason: MarkCountRefusal; readonly rejected: string; readonly nearest?: readonly NearestView[] | readonly NearestColumn[] };

/**
 * What `countRows` answers: `countMark`'s answer, or a column that was not judged because judging it would read
 * more cells than a look reads (`COUNT_ROWS_READ_LIMIT` on an engine that does not run SQL, or fewer cells than
 * the engine counted), with `note` saying how many and which limit. Never a count of part of the rows.
 */
export type RowsCountResult =
  | MarkCountResult
  | { readonly ok: true; readonly viewId: string; readonly table: string; readonly notJudged: 'over-limit'; readonly note: string };

/**
 * What `countRows` counts: the rows a view keeps under the selections that reach it and, with `field`, how many of
 * them hold a value in that column (`holdsValue`: not null, missing, NaN or an invalid Date). A look at a whole view or a whole column, as `countMark` is a look
 * at one mark.
 */
export interface RowsQuery {
  /** The view (or `viewId~layerId` layer address). */
  readonly viewId: string;
  /** A column of the view's table. Absent = the whole view: every row it keeps holds the look. */
  readonly field?: string;
}

// ── The find port: where the next match is, in the order this view is in. ──

/**
 * A find is a READ, and the narrowest one there is: it moves where a person
 * STANDS in one fixed order — exactly as a scroll does — and nothing lands on
 * the log. It never filters: the rows on screen are the same rows before and
 * after, which is what makes it safe to press repeatedly. An AGENT that wants
 * fewer rows filters (`dispatch`), and that is an act with a cause; a person
 * looking for a cell wants their table left alone.
 *
 * WHOSE EYES is the same question `ViewQuery` asks, answered by the same code:
 * the two compose the reaching clauses through ONE helper, so a find can never
 * see a row the window would have hidden.
 */
export interface FindQuery {
  /** Default: the dashboard's default table — or, for a LAYER address, that layer's own table. A `table` that disagrees is refused (`table-mismatch`), exactly as in `ViewQuery`. */
  readonly table?: string;
  /** The consumer. Absent = every live clause filters — the same "whose eyes" `ViewQuery` means by it, minus its `null`: a find has no window to fix, it moves where a person stands inside one. */
  readonly viewId?: string;
  /**
   * The order the positions are counted in. Pass the SAME sort the window was
   * read with: a position is only the offset of a row if both agree about what
   * order the rows are in.
   */
  readonly sort?: readonly SortSpec[];
  /**
   * Which columns to look in. Default: the TEXT columns of the projection at
   * the cursor — a person typing letters means the columns that hold letters. A
   * host may name others (a number column is searched as its digits); a column
   * whose type the tally never settled (`unknown`) is NOT searched by default,
   * so it has to be named. No text column to look in at all is refused
   * (`no-columns`) rather than silently searching everything.
   */
  readonly columns?: readonly string[];
  /** What a person typed. Empty once trimmed is refused by the engine (`bad-find`). */
  readonly text: string;
  /** The view position to search FROM, inclusive. */
  readonly from: number;
  /** `'forward'` = the first match at or after `from`; `'backward'` = the last match at or before it. Neither direction WRAPS — the caller decides to ask again from the other end, and can say so. */
  readonly direction: 'forward' | 'backward';
}

/**
 * Where the next match is: the position to stand at, the row's identity, and
 * how many matches the whole view holds.
 *
 * `position: null` with `matches > 0` is the honest end of a walk — there is no
 * match that way, and there are still matches the other way. Nothing here is a
 * row: a find says WHERE to look, and the window says what is there.
 */
export type FindInViewResult =
  | {
      readonly ok: true;
      /** The view position of the match, or `null` when there is none in that direction. */
      readonly position: number | null;
      /** The found row's identity — the declared key's value, or `<version>#<source index>` on a positional table. Absent exactly when `position` is null. */
      readonly rowId?: string;
      /** 1-based among the matches, in view order — "match 3 of 12" is this and `matches`. Absent exactly when `position` is null. */
      readonly ordinal?: number;
      /** How many rows in the whole view hold the text. */
      readonly matches: number;
      /** The table's data version the find was answered at — read beside the answer and re-checked after it, the same law `ViewQueryResult` keeps. */
      readonly version: string | null;
      /** The cursor commit the find was answered at — a late answer can be dropped when the cursor has moved on. */
      readonly cursor: string | null;
    }
  | {
      readonly ok: false;
      /** Every refusal a window has, plus the one only a find has: an engine that cannot answer where the next match is. */
      readonly reason: ViewQueryRefusal | 'unsupported-find';
      readonly engineReason?: RejectionReason;
      readonly rejected: string;
    };
