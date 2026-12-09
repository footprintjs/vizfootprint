/**
 * THE SENTENCES — one per note kind, each stating its count first-hand. Data
 * text (a column name, a spelling, a separator, a family) is quoted by the one
 * quoting rule (`../../name/quote.ts`), so a control character or an
 * over-long name cannot disguise the sentence around it.
 *
 * A sentence says what was counted, never what to do about it.
 */
import { quote } from '../../name/quote.js';

/**
 * Two spellings whose quotes print the same (same first characters, same
 * length — a quote is cut) must still be told apart: the sentence says how far
 * they agree and quotes each from the first character where they differ. Empty
 * when the quotes already differ.
 */
function whereTheyDiffer([a, b]: readonly [string, string]): string {
  if (quote(a) !== quote(b)) return '';
  let at = 0;
  while (a[at] === b[at]) at += 1;
  return `, which agree in their first ${String(at)} characters and differ from there: ${quote(a.slice(at))} against ${quote(b.slice(at))}`;
}
import type { ColumnFamily } from './families.js';
import { NOTES_DISTINCT_CAP, type TableNoteKind } from './types.js';

/** A family's names in a sentence: the first {@link LISTED_NAMES}, then how many more. */
export const LISTED_NAMES = 5;

const names = (columns: readonly string[]): string => {
  const shown = columns.slice(0, LISTED_NAMES).map((name) => quote(name)).join(', ');
  return columns.length > LISTED_NAMES ? `${shown} and ${String(columns.length - LISTED_NAMES)} more` : shown;
};

/** The share `count / of`, in whole percent rounded down, so a share is never overstated. */
export const percentOf = (count: number, of: number): number => Math.floor((count * 100) / of);

export const NOTE_SENTENCES = {
  noValues: (column: string, rows: number): string => `${quote(column)} holds a value in 0 of ${String(rows)} rows`,
  oneValue: (column: string, nonMissing: number, rows: number): string =>
    `${quote(column)} holds the same value in all ${String(nonMissing)} of its cells that hold a value, of ${String(rows)} rows`,
  sameCells: (columns: readonly string[], rows: number): string =>
    `${String(columns.length)} columns hold identical cells in all ${String(rows)} rows: ${names(columns)}`,
  sameCellsNotLookedFor: (count: number, of: number): string =>
    `identical columns were not looked for in ${String(count)} of ${String(of)} columns: the table is too large to compare them all`,
  fewWholeNumbers: (column: string, distinct: number, nonMissing: number): string =>
    `${quote(column)} holds whole numbers only, ${String(distinct)} different ones across its ${String(nonMissing)} cells that hold a value`,
  nearlyAllDifferentText: (column: string, distinct: number, of: number, capped: boolean, longest: number): string =>
    capped
      ? `${quote(column)} holds more than ${String(NOTES_DISTINCT_CAP)} different texts: its first ${String(of)} cells that hold a value hold ${String(distinct)} different ones (${String(percentOf(distinct, of))}%), the longest ${String(longest)} characters long`
      : `${quote(column)} holds ${String(distinct)} different texts in its ${String(of)} cells that hold a value (${String(percentOf(distinct, of))}%), the longest ${String(longest)} characters long`,
  nestedCells: (column: string, count: number, nonMissing: number): string =>
    `${String(count)} of the ${String(nonMissing)} cells of ${quote(column)} that hold a value hold a JSON array or object`,
  joinedCells: (column: string, count: number, nonMissing: number, separator: string): string =>
    `${String(count)} of the ${String(nonMissing)} cells of ${quote(column)} that hold a value hold several values joined by ${quote(separator)}`,
  twoSpellings: (column: string, count: number, spellings: readonly [string, string]): string =>
    `${String(count)} cells of ${quote(column)} write a number differently from an earlier cell of it, such as ${quote(spellings[0])} and then ${quote(spellings[1])}${whereTheyDiffer(spellings)}`,
  columnFamily: (family: ColumnFamily): string =>
    `${String(family.columns.length)} columns are named ${quote(family.family)}, differing only by ${family.by === 'number' ? 'a number' : 'a short last part'}: ${names(family.columns)}`,
  omitted: (kind: TableNoteKind, count: number, cap: number): string =>
    `${String(count)} more notes of kind ${quote(kind)} were left out; at most ${String(cap)} of a kind come back`,
} as const;
