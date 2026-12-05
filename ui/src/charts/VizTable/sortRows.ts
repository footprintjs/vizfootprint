import { compareSortValues } from 'vizfootprint/data';
import type { TableRow } from '../VizTable.js';
import type { TableSortState } from './useTableSort.js';

export function sortRows(data: readonly TableRow[], sort: TableSortState | null): readonly TableRow[] {
  if (!sort) return data;
  return [...data].sort((a, b) => compareSortValues(a[sort.field], b[sort.field], sort));
}
