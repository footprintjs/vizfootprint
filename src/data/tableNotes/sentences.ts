/**
 * THE SENTENCES — one per note kind, each stating its count first-hand. Data
 * text (a column name, a spelling, a separator, a family) is quoted by the one
 * quoting rule (`../../name/quote.ts`), so a control character or an
 * over-long name cannot disguise the sentence around it.
 *
 * A sentence says what was counted, never what to do about it.
 */
import { escapeQuote, quote, QUOTE_LIMIT } from '../../name/quote.js';

/** How many characters a cut quote shows on each side of the first place two spellings differ. */
const AROUND = 12;

/**
 * `text` cut to {@link AROUND} characters each side of `at`, each cut part
 * marked with an ellipsis outside the quotes. Asked only where the first
 * {@link QUOTE_LIMIT} characters agree, so `at` is past {@link AROUND} and the
 * earlier part is always cut.
 */
function around(text: string, at: number): string {
  const end = Math.min(text.length, at + AROUND);
  return `…${escapeQuote(text.slice(at - AROUND, end))}${end < text.length ? '…' : ''}`;
}

/**
 * Two spellings whose SHOWN quotes agree (a quote shows the first
 * {@link QUOTE_LIMIT} characters, so two long spellings that differ further on
 * print alike) must still be told apart: the sentence says how far they agree
 * and quotes each cut around the first place they differ, the earlier part
 * shortened with an ellipsis. Empty when the shown quotes already differ.
 */
function whereTheyDiffer([a, b]: readonly [string, string]): string {
  if (a === b || a.slice(0, QUOTE_LIMIT) !== b.slice(0, QUOTE_LIMIT)) return '';
  let at = 0;
  while (a[at] === b[at]) at += 1;
  return `, which agree in their first ${String(at)} characters; around where they differ: ${around(a, at)} against ${around(b, at)}`;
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
