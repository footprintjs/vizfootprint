import { compareSortValues } from 'vizfootprint/data';
import type { TableRow } from '../VizTable.js';
import type { TableSortState } from './useTableSort.js';

/** The rows in this order, first key first: the next key breaks the ties of the one before, and equal rows keep source order. */
export function sortRows(data: readonly TableRow[], sort: readonly TableSortState[] | null): readonly TableRow[] {
  if (!sort) return data;
  return [...data].sort((a, b) => {
    for (const key of sort) {
      const order = compareSortValues(a[key.field], b[key.field], key);
      if (order !== 0) return order;
    }
    return 0;
  });
}

/** A hidden key can still order the rows. An omitted cell is a blank when another row carries the key. The first key no row carries, or undefined. */
export function missingSortField(rows: readonly TableRow[], fields: readonly string[]): string | undefined {
  if (rows.length === 0) return undefined;
  return fields.find((field) => !rows.some(row => Object.hasOwn(row, field)));
}
