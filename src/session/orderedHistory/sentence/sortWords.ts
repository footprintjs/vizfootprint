/**
 * THE WORDS OF A SORT — the one owner, said by the commit log and the act
 * sentences (`./commitWords.ts`).
 *
 * | stored sort                         | words                                                               |
 * |-------------------------------------|---------------------------------------------------------------------|
 * | `[{ price, desc, last }]`           | `sorted table by price, highest first, missing last`                 |
 * | `[{ price, desc, last }, { name, asc, first }]` | `sorted table by price, highest first, missing last, then by name, lowest first, missing first` |
 * | `[]`                                | `cleared the sort on table: its rows in the table's own order`       |
 * | a value these words cannot read     | `a sort on table (a value these words cannot say)`                   |
 *
 * "Highest" and "lowest" are in the sort's one order (`../../../data/compareSortValues.ts`):
 * numbers by size, dates by time, text by its characters. Text from outside
 * goes through the caller's {@link Text} strategy, like every other commit's words.
 */
import { LAYOUT_VIEW_PREFIX } from '../../../branches/fold.js';
import { SORT_FIELD, parseSort, sortScope, type SortKey } from '../../viewSort.js';
import type { Text } from './commitWords.js';

/** Text exactly as it came (the chip's strategy; `./commitWords.ts` · `asGiven`, spelled here so the two files do not import each other's values). */
const asGiven: Text = (text) => text;

const PREFIX = `${LAYOUT_VIEW_PREFIX}${sortScope('')}`;

/** The view a commit's id names a sort of, or `undefined` when it is not a sort commit. */
export function sortViewOf(viewId: unknown, field: unknown): string | undefined {
  if (typeof viewId !== 'string' || field !== SORT_FIELD || !viewId.startsWith(PREFIX)) return undefined;
  const view = viewId.slice(PREFIX.length);
  return view.length > 0 ? view : undefined;
}

/** One key in words: `price, highest first, missing last`. */
export function sortKeyWords(key: SortKey, say: Text = asGiven): string {
  return `${say(key.field)}, ${key.dir === 'desc' ? 'highest' : 'lowest'} first, missing ${key.absent}`;
}

/** A whole sort in words, first key first: `by price, highest first, missing last, then by name, …`. */
export function sortOrderWords(sort: readonly SortKey[], say: Text = asGiven): string {
  return sort.map((key) => `by ${sortKeyWords(key, say)}`).join(', then ');
}

/** The words of a sort commit, or `undefined` when the commit is not one. `nameOf` names the view (a labelled view is named as a chart is). */
export function sortSentence(
  c: { readonly viewId?: unknown; readonly field?: unknown; readonly value?: unknown },
  say: Text,
  nameOf: (view: string) => string,
): string | undefined {
  const view = sortViewOf(c.viewId, c.field);
  if (view === undefined) return undefined;
  const named = nameOf(view);
  const stored = typeof c.value === 'string' ? parseSort(c.value) : undefined;
  if (stored === undefined) return `a sort on ${named} (a value these words cannot say)`;
  if (stored.length === 0) return `cleared the sort on ${named}: its rows in the table's own order`;
  return `sorted ${named} ${sortOrderWords(stored, say)}`;
}

/** {@link sortSentence} with the view named as given: the words of a sort commit, or `undefined`. */
export function sortWords(c: { readonly viewId?: unknown; readonly field?: unknown; readonly value?: unknown }, say: Text = asGiven): string | undefined {
  return sortSentence(c, say, say);
}
