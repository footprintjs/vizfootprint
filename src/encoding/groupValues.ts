/**
 * WHAT A GROUP VALUE IS — the one owner, below the frame fold and every chart
 * that draws groups. The fold lists a frame's groups with it (`./frame.ts` ·
 * `frameDomains`, the `group` channel), and the grouped bar and overlaid
 * histogram read their rows with it (`vizfootprint/ui` · `charts/groups`), so
 * the list a host is handed and the groups a chart draws are the same groups.
 *
 * A GROUP IS ITS VALUE WITH ITS TYPE: SameValueZero, as a selection compares a
 * row's key (`../data/predicate.ts` · `membershipOf`), and a date by its
 * instant. So `1` and `"1"` are two values; a chart that met both could not
 * tell them apart by name, and refuses them in words.
 */
import { cellString } from '../data/cellText.js';
import { compareSortValues } from '../data/compareSortValues.js';

/** The channel a bar's or a histogram's groups are bound on. */
export const GROUP_CHANNEL = 'group';

/** The channel the kinds of a network's edges are bound on, on the layer of the edges. */
export const KIND_CHANNEL = 'kind';

/**
 * One cell, as a group value. Five answers, each said in its own true words
 * by the chart that meets it:
 * - `group`: text, a finite number, a bigint, a boolean or a valid date — a group, by `id` (its value with its type), drawn and said as `name`;
 * - `absent`: null or undefined — the row has no value there;
 * - `empty`: text that is empty or blank — a value, but one no key or name could show;
 * - `unplaceable`: NaN, an infinity or an invalid date — a value no group can stand for, named as it is;
 * - `refused`: anything else (an object, an array, a function) — not a category at all.
 */
export type GroupValue =
  | { readonly kind: 'group'; readonly id: string; readonly name: string; readonly value: unknown }
  | { readonly kind: 'absent' }
  | { readonly kind: 'empty' }
  | { readonly kind: 'unplaceable'; readonly name: string }
  | { readonly kind: 'refused'; readonly name: string };

const ABSENT: GroupValue = Object.freeze({ kind: 'absent' });
const EMPTY: GroupValue = Object.freeze({ kind: 'empty' });

/** One cell as a group value (see {@link GroupValue}). The id carries the type, so `1` and `"1"` never share one. */
export function groupValueOf(cell: unknown): GroupValue {
  if (cell === null || cell === undefined) return ABSENT;
  if (typeof cell === 'string') return cell.trim() === '' ? EMPTY : { kind: 'group', id: `s:${cell}`, name: cell, value: cell };
  // `String(-0)` is "0": SameValueZero holds 0 and -0 as one value, and so does the id
  if (typeof cell === 'number') return Number.isFinite(cell) ? { kind: 'group', id: `n:${String(cell)}`, name: String(cell), value: cell } : { kind: 'unplaceable', name: String(cell) };
  if (typeof cell === 'bigint') return { kind: 'group', id: `i:${String(cell)}`, name: String(cell), value: cell };
  if (typeof cell === 'boolean') return { kind: 'group', id: `b:${String(cell)}`, name: String(cell), value: cell };
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? { kind: 'unplaceable', name: 'Invalid Date' } : { kind: 'group', id: `d:${String(cell.getTime())}`, name: cellString(cell), value: cell };
  return { kind: 'refused', name: cellString(cell) };
}

/** The library's one total order over cells (`compareSortValues`): numbers ascending, then dates ascending, then booleans, then text by code unit. */
const ASCENDING = { dir: 'asc', absent: 'last' } as const;

/**
 * THE GROUPS OF A SET OF CELLS, as a list of names: each distinct group once,
 * in the library's one total order (numbers ascending, dates ascending,
 * booleans, then text by code unit) — never the order the cells arrive in.
 * Two values that print alike keep one name, the first in that order (a chart
 * that meets both refuses them in words). Cells that are no group are left out.
 */
export function groupList(cells: readonly unknown[]): readonly string[] {
  const found = new Map<string, { readonly name: string; readonly value: unknown }>();
  for (const cell of cells) {
    const group = groupValueOf(cell);
    if (group.kind === 'group' && !found.has(group.id)) found.set(group.id, group);
  }
  const sorted = [...found.values()].sort((a, b) => compareSortValues(a.value, b.value, ASCENDING));
  return [...new Set(sorted.map((group) => group.name))];
}
