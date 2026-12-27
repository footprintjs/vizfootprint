/**
 * A small made-up dashboard for the window tests: a point chart, a line over
 * dates, a bar, a box plot, a histogram and a view that declares no encoding.
 */
import { buildDashboard } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import { allCalculations } from '../calculations/index.js';

export const KINDS = ['Casual', 'Formal', 'Party'] as const;

/** 30 rows: price rises with i, rating with price, one day per row from 1 January 2020 (a `Date`, so the column's type is `'date'`). */
export const WINDOW_ROWS = Array.from({ length: 30 }, (_, i) => ({
  id: `r${i}`,
  category: KINDS[i % 3]!,
  price: 50 + 2 * i,
  rating: Math.round((1 + 0.1 * i) * 100) / 100,
  day: new Date(Date.UTC(2020, 0, i + 1)),
}));

export function windowDef(): DashboardDef {
  return {
    meta: { title: 'window fixture' },
    data: { data: { rows: WINDOW_ROWS } },
    actors: {
      scatter: { actor: 'user', label: 'Price and rating' },
      trend: { actor: 'user', label: 'Price by day' },
      bar: { actor: 'user', label: 'Category' },
      box: { actor: 'user', label: 'Price spread' },
      hist: { actor: 'user', label: 'Price counts' },
      plain: { actor: 'user', label: 'Readout' },
    },
    encodings: [
      { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y', 'color'], initial: { x: 'price', y: 'rating' } },
      { viewId: 'trend', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'day', y: 'price' } },
      { viewId: 'bar', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'category', y: 'price' } },
      { viewId: 'box', chartKind: 'boxplot', channels: ['x', 'y'], initial: { x: 'category', y: 'price' } },
      { viewId: 'hist', chartKind: 'histogram', channels: ['x'], initial: { x: 'price' } },
    ],
    defaultTable: 'data',
  };
}

export const windowSession = () => buildDashboard(windowDef(), { analyses: allCalculations }).createSession();

export const userCause = (intent?: string): Cause => ({ requestedBy: 'user', computedBy: 'user', ...(intent !== undefined ? { intent } : {}) });
