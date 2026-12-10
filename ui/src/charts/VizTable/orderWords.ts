import { isolate } from 'vizfootprint/def';
import { sortOrderWords } from 'vizfootprint/session';
import type { TableSortState } from './useTableSort.js';

/**
 * An order of several keys in the session's words, each column by its label: `rows sorted by kind, lowest
 * first, missing last, then by Price, …` — the session's words for an order (`sortOrderWords`), each label isolated
 * in its own direction (`isolate`). One key, or none, has no such line (its header's `aria-sort` says it).
 */
export function orderWords(sort: readonly TableSortState[] | null, labels: Readonly<Record<string, string>> | undefined): string | undefined {
  if (sort === null || sort.length < 2) return undefined;
  return `rows sorted ${sortOrderWords(sort.map((key) => ({ field: labels?.[key.field] ?? key.field, dir: key.dir, absent: key.absent ?? 'last' })), isolate)}`;
}
