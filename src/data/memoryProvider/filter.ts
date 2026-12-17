import { type TableStore, storeRowCount, fieldAt } from './stores.js';
import { type PredicateClause, type Row, clauseFields, type SortSpec, type FindOptions } from '../types.js';
import { clauseMatcher } from '../predicate.js';
import { cellWriter } from '../rowRecord.js';
import { compareSortValues } from '../compareSortValues.js';
import { cellString } from '../cellText.js';

/**
 * Does row `i` pass every clause? Decided once per walk: each clause's test
 * (`clauseMatcher`, its readers chosen up front), and how a row is shown to
 * it. The row layout shows its own stored row (every cell its own,
 * `copyRow`); the column layout shows a probe holding the clauses' columns,
 * each written as an own cell (`cellWriter`), so both layouts are judged by
 * the one clause law.
 */
function rowJudge(store: TableStore, clauses: readonly PredicateClause[]): (i: number) => boolean {
  const tests = clauses.map(clauseMatcher);
  const passes = (row: Row): boolean => {
    for (let t = 0; t < tests.length; t++) if (!tests[t]!(row)) return false;
    return true;
  };
  if (store.layout === 'row') {
    const { rows } = store;
    return (i) => passes(rows[i]!);
  }
  const fields = [...new Set(clauses.flatMap((c) => clauseFields(c)))];
  const columns = fields.map((f) => store.columns[f]);
  const writers = fields.map((f) => cellWriter(f));
  return (i) => {
    const probe: Row = {};
    for (let f = 0; f < fields.length; f++) writers[f]!(probe, columns[f]?.[i]);
    return passes(probe);
  };
}

/**
 * ONE permutation of the table's rows for a sort spec: stable (ties keep
 * source order), absent values first or last per key, built once and cached
 * by the provider per (table, spec). A window walks it; a brush never rebuilds it.
 * Sorted in place in its typed array — one allocation, no boxed copy.
 */
export function sortPermutation(store: TableStore, sort: readonly SortSpec[]): Int32Array {
  const n = storeRowCount(store);
  const order = new Int32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort((x, y) => {
    for (const key of sort) {
      const result = compareSortValues(fieldAt(store, key.field, x), fieldAt(store, key.field, y), key);
      if (result !== 0) return result;
    }
    return x - y; // stable: source order breaks every tie
  });
  return order;
}

/** The cache key of a sort spec — the spec alone, never the filter. */
export function sortKey(sort: readonly SortSpec[]): string {
  return JSON.stringify(sort.map((k) => [k.field, k.dir, k.absent ?? 'last']));
}

/** How many sort permutations one table keeps unless the options say otherwise: the few sorts a person flips between, least recently used evicted. Each holds 4 bytes per row. */
export const SORT_CACHE_PER_TABLE = 8;

/**
 * The matches in `order` (or source order): every one counted, only the first
 * `need` collected — a window never allocates the whole match list.
 *
 * `extent` bounds which rows are JUDGED, by their own SOURCE position — so a
 * sorted read over an extent judges the same rows as an unsorted one and only
 * hands them back in another order (`./types.ts` · `EvaluateOptions.extent`).
 * That is why the test is on `i` and not on `k`.
 */
export function collectMatches(store: TableStore, clauses: readonly PredicateClause[], order: Int32Array | undefined, need: number | undefined, extent?: number): { readonly indices: number[]; readonly count: number } {
  const n = storeRowCount(store);
  const indices: number[] = [];
  let count = 0;
  const judge = rowJudge(store, clauses);
  for (let k = 0; k < n; k++) {
    const i = order === undefined ? k : order[k]!;
    if (extent !== undefined && i >= extent) continue;
    if (!judge(i)) continue;
    count++;
    if (need === undefined || indices.length < need) indices.push(i);
  }
  return { indices, count };
}

/**
 * One WALK of the view, answering both halves of a find at once: how many rows
 * hold the text in all, and which one the reader is being sent to.
 *
 * ONE PASS, and that is the point — the position of the next match is what only
 * an engine can answer cheaply, so answering it must not cost two scans. The
 * running match count IS the ordinal: when the hit is taken, the count so far
 * is its 1-based place among the matches.
 *
 * FORWARD keeps the FIRST hit at or after `from` (and never looks again);
 * BACKWARD keeps the LAST hit at or before `from` (so it overwrites), which is
 * why both directions are one loop and not two.
 */
export function findInOrder(
  store: TableStore,
  clauses: readonly PredicateClause[],
  order: Int32Array | undefined,
  options: FindOptions,
): { readonly matches: number; readonly hit: { readonly position: number; readonly ordinal: number; readonly index: number } | null } {
  const n = storeRowCount(store);
  const judge = rowJudge(store, clauses);
  // the needle is NOT trimmed: a space is a character a person may be looking for.
  // Only a search that is ENTIRELY whitespace is not a search, and `badFindReason`
  // has already refused that one.
  const needle = options.text.toLowerCase();
  let matches = 0;
  let position = -1;
  let hit: { readonly position: number; readonly ordinal: number; readonly index: number } | null = null;
  for (let k = 0; k < n; k++) {
    const i = order === undefined ? k : order[k]!;
    if (!judge(i)) continue;
    position += 1; // the view position: counted over the rows the filter KEPT, never over the table
    if (!options.columns.some((c) => cellString(fieldAt(store, c, i)).toLowerCase().includes(needle))) continue;
    matches += 1;
    if (options.direction === 'forward') {
      if (hit === null && position >= options.from) hit = { position, ordinal: matches, index: i };
      continue;
    }
    if (position <= options.from) hit = { position, ordinal: matches, index: i };
  }
  return { matches, hit };
}
