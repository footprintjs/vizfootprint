/**
 * WHAT A MARK DERIVES FROM ITS ROWS, KEPT WHILE THE ROWS READ THE SAME.
 *
 * A renderer is called on every host update, a hover included, and a mark's
 * data (one datum a row) used to be derived again each time. A chart that
 * keeps its marks while its data is the same (`../charts/markLayers`) can only
 * keep them when it is handed the SAME data, so the derivation is kept here.
 *
 * It is NOT kept by the rows array's identity. A host may change the rows it
 * holds where they stand (push a row, edit a cell, sort) and push the same
 * array again, and a picture that shows other rows than the host holds says
 * something the data does not. So on EVERY call the cells the mark reads are
 * read again and compared with the last reading; only when every one is the
 * same is the kept data handed back. That is one pass over the rows a call
 * and it builds nothing; `bench/draw` times it (its "same rows again").
 *
 * THE SAME READING: the same number of rows, the same row objects in the same
 * order, and in each row the same cell under each field the mark reads (an
 * absent cell is another thing than one holding `undefined`). A cell that is
 * an object must be the same object AND read as the same text, which is all a
 * mark reads off one (`String(cell)`; a `Date` by its time, which decides its
 * text): a `Date` moved where it stands is seen.
 *
 * NOT SEEN: a cell under a field the mark does not read. What reads such a
 * cell asks again by its own means (a scatter's selection: `pointMark.tsx`).
 *
 * ONE READING IS KEPT A MARK, the newest, so a mark holds one derived table
 * and no more. A host that hands a new array of the same rows is handed the
 * data it had; a re-encode replaces it.
 */
import { hasCell } from 'vizfootprint/data';
import type { RenderRow } from './types.js';

/** What a mark hands `perRows`. */
export interface RowReading {
  /** What lives as long as the mount does: a renderer hands the voice bundle its mark speaks with (`MarkDraw.callbacks`), so what is kept goes when the mount does. */
  readonly owner: object;
  /** Which mark of that owner is asking: its kind, and its layer when it is one of a frame (two layers may speak with one bundle). */
  readonly mark: string;
  /** Everything the derivation reads besides the cells: the bound fields, the scale. */
  readonly reading: string;
  readonly rows: readonly RenderRow[];
  /** The row fields whose cells the derivation reads. */
  readonly fields: readonly string[];
}

/** The marks kept for one owner, the oldest let go: a frame has a few layers, and a layer whose id changes must not be kept for ever. */
const MARKS = 16;

/** A cell its row does not carry. */
const ABSENT = Symbol('absent');

interface Kept {
  readonly reading: string;
  /** The rows as they stood: the array is the host's to change, so this is a copy of it. */
  readonly rows: readonly RenderRow[];
  /** The cells read, row after row, one a field. */
  readonly cells: readonly unknown[];
  /** What a mark reads off a cell that is an object, by the cell's place in `cells`. */
  readonly forms: ReadonlyMap<number, unknown>;
  readonly value: unknown;
}

const kept = new WeakMap<object, Map<string, Kept>>();

/** What a mark reads off an object cell: its text; a `Date`'s time, which decides its text. A cell that cannot be read is like no other, itself included. */
function formOf(cell: object): unknown {
  try {
    return cell instanceof Date ? cell.getTime() : String(cell);
  } catch {
    return Symbol('unreadable');
  }
}

const isObject = (cell: unknown): cell is object => typeof cell === 'object' && cell !== null;

// the reading law (`vizfootprint/data` · `hasCell`): a row that lacks a column named `constructor` has no such cell, it does not inherit one
const readingOf = (row: RenderRow, field: string): unknown => (hasCell(row, field) ? row[field] : ABSENT);

/** Do these rows read as the kept reading did? Stops at the first cell that does not, and builds nothing. */
function same(asked: RowReading, was: Kept): boolean {
  const { rows, fields } = asked;
  if (asked.reading !== was.reading || rows.length !== was.rows.length) return false;
  let at = 0;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]!;
    if (row !== was.rows[r]) return false;
    for (const field of fields) {
      const cell = readingOf(row, field);
      if (!Object.is(cell, was.cells[at])) return false;
      if (isObject(cell) && !Object.is(formOf(cell), was.forms.get(at))) return false;
      at += 1;
    }
  }
  return true;
}

/** The rows and their cells as they stand now, with what was derived from them. */
function read(asked: RowReading, value: unknown): Kept {
  const cells: unknown[] = [];
  const forms = new Map<number, unknown>();
  for (const row of asked.rows) {
    for (const field of asked.fields) {
      const cell = readingOf(row, field);
      if (isObject(cell)) forms.set(cells.length, formOf(cell));
      cells.push(cell);
    }
  }
  return { reading: asked.reading, rows: asked.rows.slice(), cells, forms, value };
}

/** `derive()` for these rows under this reading, derived again only when the rows read differently from the last time this mark asked. */
export function perRows<T>(asked: RowReading, derive: () => T): T {
  let marks = kept.get(asked.owner);
  if (marks === undefined) kept.set(asked.owner, (marks = new Map()));
  const was = marks.get(asked.mark);
  if (was !== undefined && same(asked, was)) return was.value as T;
  if (was === undefined && marks.size >= MARKS) marks.delete(marks.keys().next().value!);
  const now = read(asked, derive());
  marks.set(asked.mark, now);
  return now.value as T;
}
