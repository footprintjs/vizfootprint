/**
 * TABLE NOTES — which columns will mislead a picture, as measured facts.
 *
 * `tableNotes(input)` reads a table ONCE (`foldOnce`, one recorder per column
 * beside the type rule `describeTable` uses) and returns notes: each a kind,
 * the columns it is about, the counts, and one plain sentence that states
 * them. A note is a fact, never a verdict: the library says what it counted,
 * the host decides what to do. Nothing is reshaped, renamed or dropped.
 *
 * Memory does not grow with the rows past the caps: each column keeps at most
 * {@link NOTES_DISTINCT_CAP} distinct values, as many number spellings and as
 * many list pieces per separator. Columns with identical cells are found by a
 * per-column signature, then an exact compare of the candidates only, within a
 * budget of cell comparisons (`compareBudget`); when it runs out, a note says
 * so (`./sameCells.ts`).
 *
 * Order is deterministic: by kind ({@link TABLE_NOTE_KINDS}), then by where
 * the note's first column stands in the table. At most `notesPerKind` notes of
 * one kind come back; `omitted` counts the rest.
 */
import { columnTypes, foldOnce, type RowRecorder } from '../fold.js';
import { readInput } from '../describeTable.js';
import type { ColumnType, Row } from '../types.js';
import { columnTally, type ColumnTally } from './column.js';
import { columnFamilies } from './families.js';
import { sameCellGroups } from './sameCells.js';
import { NOTE_SENTENCES } from './sentences.js';
import {
  COMPARE_BUDGET,
  DIFFERENT_AT_LEAST,
  FEW_WHOLE_AT_MOST,
  JOINED_AT_LEAST,
  JOINED_SEPARATORS,
  LONG_TEXT,
  NEARLY_ALL_DIFFERENT,
  NOTES_PER_KIND,
  TABLE_NOTE_KINDS,
  type OmittedNotes,
  type TableNote,
  type TableNoteKind,
  type TableNotes,
  type TableNotesOptions,
} from './types.js';

/** The notes one column's tally gives, in kind order. */
function columnNotes(tally: ColumnTally, type: ColumnType, rows: number): TableNote[] {
  const { name, nonMissing, distinct } = tally;
  const columns = [name];
  if (nonMissing === 0) return [{ kind: 'no-values', columns, count: 0, of: rows, sentence: NOTE_SENTENCES.noValues(name, rows) }];
  const notes: TableNote[] = [];
  // one value in ONE cell proves nothing about whether the column varies (the chooser's own rule)
  if (distinct === 1 && nonMissing >= 2) {
    notes.push({ kind: 'one-value', columns, count: nonMissing, of: rows, distinct, sentence: NOTE_SENTENCES.oneValue(name, nonMissing, rows) });
  }
  if (type === 'number' && tally.allWhole && distinct >= 2 && distinct <= FEW_WHOLE_AT_MOST) {
    notes.push({ kind: 'few-whole-numbers', columns, count: distinct, of: nonMissing, distinct, sentence: NOTE_SENTENCES.fewWholeNumbers(name, distinct, nonMissing) });
  }
  // past the distinct cap the share is the one measured over the cells read until the cap
  const of = tally.distinctOf;
  if (type === 'string' && of >= DIFFERENT_AT_LEAST && distinct >= NEARLY_ALL_DIFFERENT * of && tally.longest >= LONG_TEXT) {
    notes.push({
      kind: 'nearly-all-different-text',
      columns,
      count: distinct,
      of,
      distinct,
      longest: tally.longest,
      sentence: NOTE_SENTENCES.nearlyAllDifferentText(name, distinct, of, tally.capped, tally.longest),
    });
  }
  if (tally.nested > 0) {
    notes.push({ kind: 'nested-cells', columns, count: tally.nested, of: nonMissing, sentence: NOTE_SENTENCES.nestedCells(name, tally.nested, nonMissing) });
  }
  for (const separator of JOINED_SEPARATORS) {
    // A FALSE NOTE IS WORSE THAN A MISSING ONE: "several values" is said only on evidence that the
    // pieces are values — two cells joined so at least, and a piece that recurs or pieces of one token
    const joined = tally.joined.get(separator)!;
    if (joined.cells >= JOINED_AT_LEAST && (joined.recurring || joined.tokens)) {
      notes.push({ kind: 'joined-cells', columns, count: joined.cells, of: nonMissing, separator, sentence: NOTE_SENTENCES.joinedCells(name, joined.cells, nonMissing, separator) });
    }
  }
  if (tally.spellings !== undefined) {
    notes.push({ kind: 'two-spellings', columns, count: tally.respelled, spellings: tally.spellings, sentence: NOTE_SENTENCES.twoSpellings(name, tally.respelled, tally.spellings) });
  }
  return notes;
}

/** A count option, refused when it is not a whole number of zero or more (or `Infinity`: no limit). */
function countOption(name: string, given: number | undefined, otherwise: number): number {
  const count = given ?? otherwise;
  if (count !== Number.POSITIVE_INFINITY && !(Number.isInteger(count) && count >= 0)) {
    throw new RangeError(`tableNotes: ${name} must be a whole number of zero or more, or Infinity, not ${String(count)}`);
  }
  return count;
}

/**
 * Read a table once and say, as counted facts, which of its columns will
 * mislead a picture.
 *
 * ```ts
 * tableNotes('id,unit,score\n1,kg,3\n2,kg,4\n3,kg,3\n').notes.map((note) => note.sentence);
 * // [ '"unit" holds the same value in all 3 of its cells that hold a value, of 3 rows',
 * //   '"id" holds whole numbers only, 3 different ones across its 3 cells that hold a value',
 * //   '"score" holds whole numbers only, 2 different ones across its 3 cells that hold a value' ]
 * ```
 */
export function tableNotes(input: string | readonly Row[], options: TableNotesOptions = {}): TableNotes {
  const cap = countOption('notesPerKind', options.notesPerKind, NOTES_PER_KIND);
  const budget = countOption('compareBudget', options.compareBudget, COMPARE_BUDGET);
  const { rows, names } = readInput(input, options);
  // `#types` cannot collide with a column's key: every column key is prefixed `c:`
  const recorders: Record<string, RowRecorder<unknown>> = { '#types': columnTypes(names) };
  for (const name of names) recorders[`c:${name}`] = columnTally(name);
  const folded = foldOnce(rows, recorders) as Record<string, unknown>;
  const types = folded['#types'] as Readonly<Record<string, ColumnType>>;
  const tallies = names.map((name) => folded[`c:${name}`] as ColumnTally);

  const found: TableNote[] = tallies.flatMap((tally) => columnNotes(tally, types[tally.name]!, rows.length));
  const same = sameCellGroups(rows, tallies, budget);
  for (const columns of same.groups) {
    found.push({ kind: 'same-cells', columns, count: columns.length, of: rows.length, sentence: NOTE_SENTENCES.sameCells(columns, rows.length) });
  }
  if (same.notLookedFor.length > 0) {
    const count = same.notLookedFor.length;
    found.push({ kind: 'same-cells-not-looked-for', columns: same.notLookedFor, count, of: names.length, sentence: NOTE_SENTENCES.sameCellsNotLookedFor(count, names.length) });
  }
  for (const family of columnFamilies(names)) {
    found.push({ kind: 'column-family', columns: family.columns, count: family.columns.length, family: family.family, sentence: NOTE_SENTENCES.columnFamily(family) });
  }

  const order = new Map(names.map((name, i) => [name, i]));
  const notes: TableNote[] = [];
  const omitted: OmittedNotes[] = [];
  for (const kind of TABLE_NOTE_KINDS) {
    // a stable sort: notes of one column keep the order they were found in (a column's separators, in list order)
    const ofKind = found.filter((note) => note.kind === kind).sort((a, b) => order.get(a.columns[0]!)! - order.get(b.columns[0]!)!);
    notes.push(...ofKind.slice(0, cap));
    if (ofKind.length > cap) omitted.push(omittedOf(kind, ofKind.length - cap, cap));
  }
  return { rows: rows.length, notes, omitted };
}

const omittedOf = (kind: TableNoteKind, count: number, cap: number): OmittedNotes => ({ kind, count, sentence: NOTE_SENTENCES.omitted(kind, count, cap) });
