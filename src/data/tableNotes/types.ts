/**
 * The shapes of a table's NOTES: measured facts with counts, each with one
 * plain sentence. A note says what was counted; it never says what to do.
 */

/**
 * The closed list of what a note can be about, in the order notes come back.
 *
 *  - `no-values` — a column no row holds a value in;
 *  - `one-value` — a column whose cells that hold a value all hold the same one;
 *  - `same-cells` — two or more columns whose cells are identical in every row;
 *  - `same-cells-not-looked-for` — the columns the comparison budget did not let
 *    the same-cells check finish, so nothing is claimed about them;
 *  - `few-whole-numbers` — a number column of whole numbers only, and few of them;
 *  - `nearly-all-different-text` — a text column whose values are nearly all different, and long;
 *  - `nested-cells` — cells that hold a JSON array or object;
 *  - `joined-cells` — cells that hold several values joined by a separator, on
 *    evidence that the pieces are values (they recur, or each is one token);
 *  - `two-spellings` — one number written two ways in one column ("0" and "0.0");
 *  - `column-family` — columns whose names differ only by a number or one short last part.
 */
export type TableNoteKind =
  | 'no-values'
  | 'one-value'
  | 'same-cells'
  | 'same-cells-not-looked-for'
  | 'few-whole-numbers'
  | 'nearly-all-different-text'
  | 'nested-cells'
  | 'joined-cells'
  | 'two-spellings'
  | 'column-family';

/** One measured fact about a table. */
export interface TableNote {
  readonly kind: TableNoteKind;
  /** The columns it is about, in the table's order: one, or every column of a group or family. */
  readonly columns: readonly string[];
  /** The count the sentence states first (rows, cells, columns — the sentence says which). */
  readonly count: number;
  /** What `count` is out of, when it is a share: the rows, or the cells holding a value. */
  readonly of?: number;
  /** How many different values, when the note is about that. */
  readonly distinct?: number;
  /** The longest value's length in characters (`nearly-all-different-text`). */
  readonly longest?: number;
  /** The separator counted (`joined-cells`). */
  readonly separator?: string;
  /** Two spellings of one number, as the cells hold them (`two-spellings`). */
  readonly spellings?: readonly [string, string];
  /** The part the names share (`column-family`). */
  readonly family?: string;
  /** The fact, in one plain sentence that states its count. */
  readonly sentence: string;
}

/** Notes of one kind past the cap: how many, and a sentence that says so. */
export interface OmittedNotes {
  readonly kind: TableNoteKind;
  readonly count: number;
  readonly sentence: string;
}

export interface TableNotes {
  /** How many rows were read. */
  readonly rows: number;
  /** The notes, by kind in {@link TABLE_NOTE_KINDS} order, then by the table's column order. */
  readonly notes: readonly TableNote[];
  /** Per kind that had more notes than the cap, how many were left out. */
  readonly omitted: readonly OmittedNotes[];
}

export interface TableNotesOptions {
  /** The CSV delimiter, when the input is text. Default `,`. */
  readonly delimiter?: string;
  /** The most notes of one kind that come back (a whole number of zero or more, or `Infinity`); the rest are counted in `omitted`. Default {@link NOTES_PER_KIND}. */
  readonly notesPerKind?: number;
  /**
   * The most cells the same-cells check compares (a whole number of zero or
   * more, or `Infinity`). When it runs out, a `same-cells-not-looked-for` note
   * names the columns left, and no column is called identical unless it was
   * compared in full. Default {@link COMPARE_BUDGET}.
   */
  readonly compareBudget?: number;
}

/** The kinds, in the order notes come back. */
export const TABLE_NOTE_KINDS: readonly TableNoteKind[] = Object.freeze([
  'no-values',
  'one-value',
  'same-cells',
  'same-cells-not-looked-for',
  'few-whole-numbers',
  'nearly-all-different-text',
  'nested-cells',
  'joined-cells',
  'two-spellings',
  'column-family',
]);

/** The most notes of one kind that come back unless the caller says otherwise. */
export const NOTES_PER_KIND = 20;
/** A number column of whole numbers is noted when it holds at most this many different ones. */
export const FEW_WHOLE_AT_MOST = 12;
/** A text column is nearly all different when its distinct values are at least this share of its cells that hold one… */
export const NEARLY_ALL_DIFFERENT = 0.9;
/** …across at least this many cells… */
export const DIFFERENT_AT_LEAST = 10;
/** …and its longest value is at least this many characters. */
export const LONG_TEXT = 40;
/**
 * The cell comparisons the same-cells check may spend unless the caller says
 * otherwise: twenty full comparisons of 100,000-row columns, two hundred of
 * 10,000-row ones. Chosen by measurement on the machine this was built on: the
 * worst case that could be built — 200 columns of 100,000 rows sharing one
 * signature, each differing from the others only near the end — spends it in
 * about a quarter of a second, on top of the walk every table of that size
 * pays (about a second). A column whose signature no other column shares
 * spends none of it.
 */
export const COMPARE_BUDGET = 2_000_000;
/** The most distinct values a column's tally keeps; past it a count is a lower bound and says so. */
export const NOTES_DISTINCT_CAP = 10_000;
/** The separators a joined list is counted by. A comma is not one: prose is full of them. */
export const JOINED_SEPARATORS: readonly string[] = Object.freeze([';', '|']);
/** Several values joined by a separator are noted when at least this many cells are joined that way. */
export const JOINED_AT_LEAST = 2;
/** A family is noted when at least this many columns share its name. */
export const FAMILY_AT_LEAST = 3;
/** The longest last part (in characters) a name may differ by and still be one family. */
export const FAMILY_LAST_PART_AT_MOST = 4;
