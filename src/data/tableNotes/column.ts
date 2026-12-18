/**
 * ONE COLUMN, COUNTED IN ONE WALK — everything a note about a single column
 * needs, gathered as the rows go by, in memory that does not grow with the
 * rows: the distinct values are kept until there are more than
 * {@link NOTES_DISTINCT_CAP} (then they are let go and the count says over how
 * many cells it was taken), the first spellings of numbers and the pieces of
 * joined lists up to the same cap, and everything else is a counter.
 *
 * A cell holds a value by the shared rule `describeTable` counts with
 * (`holdsValue`: null, undefined, `NaN` and an invalid Date hold none).
 */
import type { RowRecorder } from '../fold.js';
import type { Row } from '../types.js';
import { holdsValue } from '../describeTable.js';
import { cellReader } from '../rowRecord.js';
import { decimalValue } from './decimal.js';
import { JOINED_SEPARATORS, NOTES_DISTINCT_CAP } from './types.js';

/** What one separator joined in a column's text cells. */
export interface JoinedTally {
  /** Text cells that split on the separator into two pieces or more, every piece non-empty. */
  readonly cells: number;
  /** True when some trimmed piece stands in two cells or more. */
  readonly recurring: boolean;
  /** True when every piece of every such cell is one token: no space inside it. */
  readonly tokens: boolean;
}

/** What one column's walk counted. */
export interface ColumnTally {
  readonly name: string;
  readonly nonMissing: number;
  /** Distinct values among the first {@link distinctOf} cells that hold one. */
  readonly distinct: number;
  /**
   * The cells `distinct` was counted over: every cell that holds a value, or,
   * once the column passed {@link NOTES_DISTINCT_CAP} distinct values, the
   * cells read up to that point (then `distinct` is the cap plus one).
   */
  readonly distinctOf: number;
  /** True when the column holds more distinct values than the cap. */
  readonly capped: boolean;
  /** How many cells held a number, and whether every one was whole. */
  readonly numbers: number;
  readonly allWhole: boolean;
  /** How many cells held text, and the longest text's length. */
  readonly texts: number;
  readonly longest: number;
  /** Cells holding a JSON array or object (as text, or as the value itself). */
  readonly nested: number;
  /** Per separator, what it joined. */
  readonly joined: ReadonlyMap<string, JoinedTally>;
  /** Cells whose text writes a decimal value differently from the first cell that wrote it, and the first such pair (earlier spelling first). */
  readonly respelled: number;
  readonly spellings?: readonly [string, string];
  /**
   * The column's SIGNATURE, which same-cells candidates are found by: two
   * columns with identical cells always have equal signatures, so columns with
   * unequal ones are never compared; columns with equal ones are then compared
   * cell by cell. It is a summary of counts and sums, not a hash (hashes live
   * in `src/name`), so equal signatures prove nothing on their own.
   */
  readonly signature: string;
}

/**
 * A cell as one comparable key: its kind and its value, so `0` and `"0"` are
 * different cells and two copies of one cell are equal. The first and last
 * cell of the signature are written with it.
 */
export function cellKey(value: unknown): string {
  if (!holdsValue(value)) return '\u0000';
  if (typeof value === 'number') return `n${String(value)}`;
  if (typeof value === 'string') return `s${value}`;
  if (typeof value === 'boolean') return `b${String(value)}`;
  if (value instanceof Date) return `d${String(value.getTime())}`;
  return `o${stringified(value)}`;
}

/**
 * True when two cells are the same cell by {@link cellKey}'s rule, without
 * writing either key for the common cases: missing beside missing, one
 * primitive beside an equal one of the same kind, one instant beside another.
 */
export function sameCell(a: unknown, b: unknown): boolean {
  const heldA = holdsValue(a);
  if (heldA !== holdsValue(b)) return false;
  if (!heldA) return true;
  const kind = typeof a;
  if (kind !== typeof b) return false;
  if (kind !== 'object') return a === b || cellKey(a) === cellKey(b);
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  return cellKey(a) === cellKey(b);
}

/** An object's text for its key; one a JSON writer cannot write (a cycle, a BigInt) keys by its kind alone. */
function stringified(value: unknown): string {
  try {
    return JSON.stringify(value) ?? typeof value;
  } catch {
    return typeof value;
  }
}

/** True when the cell holds a JSON array or object: the value itself, or text that parses to one. */
function isNested(value: unknown): boolean {
  if (typeof value !== 'string') return typeof value === 'object' && value !== null && !(value instanceof Date);
  const head = value.trimStart()[0];
  if (head !== '[' && head !== '{') return false;
  try {
    JSON.parse(value); // text that opens with `[` or `{` and parses IS an array or an object
    return true;
  } catch {
    return false;
  }
}

/** A cell's contribution to the signature's sums: a number for its kind and value, cheap to take. */
function codeOf(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : value > 0 ? 1.5 : -1.5;
  if (typeof value === 'string') return value.length * 65_537 + (value.charCodeAt(0) || 0) * 257 + (value.charCodeAt(value.length >> 1) || 0);
  if (typeof value === 'boolean') return value ? 2 : 3;
  if (value instanceof Date) return value.getTime();
  return 7;
}

/** One separator's running tally. */
class Joins {
  cells = 0;
  recurring = false;
  tokens = true;
  /** piece → the first whole cell (its trimmed parts, joined) that held it. */
  private readonly pieces = new Map<string, string>();
  see(text: string, separator: string): void {
    if (!text.includes(separator)) return;
    const parts = text.split(separator).map((part) => part.trim());
    if (parts.some((part) => part.length === 0)) return;
    this.cells += 1;
    // a piece RECURS only across cells that differ as wholes: the same prose
    // cell written twice ("yes; I agree", twice) is one value repeated, not a list
    const whole = parts.join(separator);
    for (const piece of new Set(parts)) {
      if (/\s/.test(piece)) this.tokens = false;
      const first = this.pieces.get(piece);
      if (first !== undefined) {
        if (first !== whole) this.recurring = true;
      } else if (this.pieces.size < NOTES_DISTINCT_CAP) this.pieces.set(piece, whole);
    }
  }
  result(): JoinedTally {
    return { cells: this.cells, recurring: this.recurring, tokens: this.tokens };
  }
}

/** The recorder for one column. */
export function columnTally(name: string): RowRecorder<ColumnTally> {
  const primitives = new Set<unknown>(); // numbers, strings and booleans, by value and kind (`0` is not `"0"`)
  const keyed = new Set<string>(); // instants and objects, by their key
  let capped = false;
  let cappedAt = 0;
  let nonMissing = 0;
  let numbers = 0;
  let allWhole = true;
  let texts = 0;
  let longest = 0;
  let nested = 0;
  const joins = JOINED_SEPARATORS.map((separator) => [separator, new Joins()] as const);
  const firstSpelling = new Map<string, string>();
  let respelled = 0;
  let spellings: [string, string] | undefined;
  // the signature: counts, two sums over the cells (one weighted by position), and the first and last cell
  let missingAt = 0;
  let sum = 0;
  let weighted = 0;
  let first = '';
  let last: unknown;

  // a cell is a property of the row: a column named like an inherited member is read only where the row owns it
  const read = cellReader(name);
  return {
    step(row: Row, index: number): void {
      const value = read(row);
      if (index === 0) first = cellKey(value);
      last = value;
      if (!holdsValue(value)) {
        missingAt += index + 1;
        return;
      }
      nonMissing += 1;
      const code = codeOf(value);
      sum += code;
      weighted += code * ((index % 7) + 1);
      if (!capped) {
        if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') primitives.add(value);
        else keyed.add(cellKey(value));
        if (primitives.size + keyed.size > NOTES_DISTINCT_CAP) {
          capped = true;
          cappedAt = nonMissing;
          primitives.clear(); // past the cap the values are not needed: the count is "more than the cap"
          keyed.clear();
        }
      }
      if (typeof value === 'number') {
        numbers += 1;
        if (!Number.isInteger(value)) allWhole = false;
        return;
      }
      if (isNested(value)) {
        nested += 1;
        return;
      }
      if (typeof value !== 'string') return;
      texts += 1;
      if (value.length > longest) longest = value.length;
      for (const [separator, tally] of joins) tally.see(value, separator);
      const exact = decimalValue(value);
      if (exact === undefined) return;
      const before = firstSpelling.get(exact);
      if (before === undefined) {
        if (firstSpelling.size < NOTES_DISTINCT_CAP) firstSpelling.set(exact, value);
      } else if (before !== value) {
        respelled += 1;
        spellings ??= [before, value];
      }
    },
    result(): ColumnTally {
      const distinct = capped ? NOTES_DISTINCT_CAP + 1 : primitives.size + keyed.size;
      return {
        name,
        nonMissing,
        distinct,
        distinctOf: capped ? cappedAt : nonMissing,
        capped,
        numbers,
        allWhole: numbers > 0 && allWhole,
        texts,
        longest,
        nested,
        joined: new Map(joins.map(([separator, tally]) => [separator, tally.result()])),
        respelled,
        ...(spellings === undefined ? {} : { spellings }),
        signature: [nonMissing, capped ? 'c' : distinct, missingAt, sum, weighted, first, cellKey(last)].join('\u0001'),
      };
    },
  };
}
