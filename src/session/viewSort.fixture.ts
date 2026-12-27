/**
 * A small made-up dashboard for the sort tests: a table, a bar chart, and rows
 * with one price missing.
 */
import { buildDashboard } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import { allCalculations } from '../calculations/index.js';

/** Six rows; `r3` has no price. */
export const SORT_ROWS = [
  { id: 'r0', name: 'Lamp', category: 'Home', price: 40 },
  { id: 'r1', name: 'Desk', category: 'Office', price: 120 },
  { id: 'r2', name: 'Mug', category: 'Home', price: 8 },
  { id: 'r3', name: 'Chair', category: 'Office', price: null },
  { id: 'r4', name: 'Rug', category: 'Home', price: 75 },
  { id: 'r5', name: 'Pen', category: 'Office', price: 2 },
];

export function sortDef(): DashboardDef {
  return {
    meta: { title: 'sort fixture' },
    data: { data: { rows: SORT_ROWS } },
    actors: {
      table: { actor: 'user', label: 'Items' },
      bar: { actor: 'user', label: 'Category' },
    },
    encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
    defaultTable: 'data',
  };
}

export const sortSession = () => buildDashboard(sortDef(), { analyses: allCalculations }).createSession();

export const userCause = (intent?: string): Cause => ({ requestedBy: 'user', computedBy: 'user', ...(intent !== undefined ? { intent } : {}) });
