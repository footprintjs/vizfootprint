/**
 * ONE COLUMN, COUNTED IN ONE WALK — everything a note about a single column
 * needs, gathered as the rows go by, in memory that does not grow with the
 * rows: the distinct values are kept until there are more than
 * {@link NOTES_DISTINCT_CAP} (then they are let go and the count says over how
 * many cells it was taken), the first spellings of numbers up to the same
 * cap, and everything else is a counter.
 *
 * A cell holds a value by the one rule `describeTable` counts with
 * (`holdsValue`: null, undefined, `NaN` and an invalid Date hold none).
 */
import type { RowRecorder } from '../fold.js';
import type { Row } from '../types.js';
import { holdsValue } from '../describeTable.js';
import { JOINED_SEPARATORS, NOTES_DISTINCT_CAP } from './types.js';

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
  /** Per separator, the text cells it joins into two parts or more. */
  readonly joined: ReadonlyMap<string, number>;
  /** Cells whose text writes a number differently from the first cell that wrote it, and the first such pair (earlier spelling first). */
  readonly respelled: number;
  readonly spellings?: readonly [string, string];
  /**
   * The column's SIGNATURE, which same-cells candidates are found by: two
   * columns with identical cells always have equal signatures, so columns with
   * unequal ones are never compared; columns with equal ones are then compared
   * cell by cell. It is a summary of counts, not a hash (hashes live in
   * `src/name`), so equal signatures prove nothing on their own.
   */
  readonly signature: string;
}

/** A number written in plain decimal or exponent form, as text — the only text this reads as a number. */
const NUMBER_TEXT = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * A cell as one comparable key: its kind and its value, so `0` and `"0"` are
 * different cells and two copies of one cell are equal. The one key both the
 * distinct count and the same-cells compare use.
 */
export function cellKey(value: unknown): string {
  if (!holdsValue(value)) return '\u0000';
  if (typeof value === 'number') return `n${String(value)}`;
  if (typeof value === 'string') return `s${value}`;
  if (typeof value === 'boolean') return `b${String(value)}`;
  if (value instanceof Date) return `d${String(value.getTime())}`;
  return `o${stringified(value)}`;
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

/** True when `text` splits on `separator` into two parts or more that each hold something. */
function joinsBy(text: string, separator: string): boolean {
  return text.includes(separator) && text.split(separator).every((part) => part.trim().length > 0);
}

/** The recorder for one column. */
export function columnTally(name: string): RowRecorder<ColumnTally> {
  const seen = new Set<string>();
  let capped = false;
  let cappedAt = 0;
  let nonMissing = 0;
  let numbers = 0;
  let allWhole = true;
  let texts = 0;
  let longest = 0;
  let nested = 0;
  const joined = new Map<string, number>(JOINED_SEPARATORS.map((s) => [s, 0]));
  const firstSpelling = new Map<number, string>();
  let respelled = 0;
  let spellings: [string, string] | undefined;
  // the signature: a summary of the column's cells, row by row — order-sensitive sums, and the first and last cell
  let missingAt = 0;
  let lengths = 0;
  let first = '';
  let last = '';

  return {
    step(row: Row, index: number): void {
      const value = row[name];
      const key = cellKey(value);
      if (index === 0) first = key;
      last = key;
      lengths += key.length * ((index % 7) + 1);
      if (key === '\u0000') {
        missingAt += index + 1;
        return;
      }
      nonMissing += 1;
      if (!capped) {
        seen.add(key);
        if (seen.size > NOTES_DISTINCT_CAP) {
          capped = true;
          cappedAt = nonMissing;
          seen.clear(); // past the cap the values are not needed: the count is "more than the cap"
        }
      }
      if (typeof value === 'number') {
        numbers += 1;
        if (!Number.isInteger(value)) allWhole = false;
      }
      if (isNested(value)) {
        nested += 1;
        return;
      }
      if (typeof value !== 'string') return;
      texts += 1;
      if (value.length > longest) longest = value.length;
      for (const separator of JOINED_SEPARATORS) if (joinsBy(value, separator)) joined.set(separator, joined.get(separator)! + 1);
      if (!NUMBER_TEXT.test(value)) return;
      const n = Number(value);
      const before = firstSpelling.get(n);
      if (before === undefined) {
        if (firstSpelling.size < NOTES_DISTINCT_CAP) firstSpelling.set(n, value);
      } else if (before !== value) {
        respelled += 1;
        spellings ??= [before, value];
      }
    },
    result(): ColumnTally {
      return {
        name,
        nonMissing,
        distinct: capped ? NOTES_DISTINCT_CAP + 1 : seen.size,
        distinctOf: capped ? cappedAt : nonMissing,
        capped,
        numbers,
        allWhole: numbers > 0 && allWhole,
        texts,
        longest,
        nested,
        joined,
        respelled,
        ...(spellings === undefined ? {} : { spellings }),
        signature: [nonMissing, capped ? 'c' : seen.size, missingAt, lengths, first, last].join('\u0001'),
      };
    },
  };
}
