import { compareSortValues } from 'vizfootprint/data';
import type { TableRow } from '../VizTable.js';
import type { TableSortState } from './useTableSort.js';

export function sortRows(data: readonly TableRow[], sort: TableSortState | null): readonly TableRow[] {
  if (!sort) return data;
  return [...data].sort((a, b) => compareSortValues(a[sort.field], b[sort.field], sort));
}

/** A hidden key can still order the rows. An omitted cell is a blank when another row carries the key. */
export function missingSortField(rows: readonly TableRow[], field: string | undefined): boolean {
  return field !== undefined && rows.length > 0 && !rows.some(row => Object.hasOwn(row, field));
}
