/**
 * A small linked dashboard for the `views[].rowCount` suites: one table, five
 * charts, and one link of every response out of `A` and three out of `B`, each
 * `B` link with its own `onClear`. Not shipped (a `.fixture.ts`); vitest
 * ignores it.
 *
 * Every number a test expects is worked out from {@link SALES} by the test's
 * own filter ({@link keep}), never read from the library.
 */
import type { DashboardDef } from '../def/index.js';
import type { Cause } from '../cause/index.js';

export const REGIONS = ['North', 'South', 'East', 'West'] as const;

/** 12 rows: units 5, 10, … 60; regions in turn; price 10, 13, 16, 19 in turn. */
export const SALES = Array.from({ length: 12 }, (_, i) => ({
  id: `r${i + 1}`,
  region: REGIONS[i % 4]!,
  units: 5 * (i + 1),
  price: 10 + 3 * (i % 4),
}));

export type SaleRow = (typeof SALES)[number];

/** The test's own filter: the rows every condition keeps. */
export const keep = (rows: readonly SaleRow[], ...conditions: readonly ((row: SaleRow) => boolean)[]): number => rows.filter((row) => conditions.every((c) => c(row))).length;
export const unitsIn = (lo: number, hi: number) => (row: SaleRow): boolean => row.units >= lo && row.units <= hi;
export const regionIs = (region: string) => (row: SaleRow): boolean => row.region === region;

export const person = (intent = 'look'): Cause => ({ requestedBy: 'user', computedBy: 'user', intent });

/**
 * A → B filter, A → C highlight, A → D navigate, A → E mirror (all on a range);
 * B → C filter (clear: showAll, the default), B → D filter (clear: leave),
 * B → E filter (clear: excludeAll) (all on a pick). No other edge.
 */
export function linkedDef(rows: readonly Record<string, unknown>[] = SALES): DashboardDef {
  return {
    meta: { title: 'row counts' },
    data: { sales: { rows: rows as Record<string, unknown>[] as never, key: 'id' } },
    defaultTable: 'sales',
    actors: {
      A: { actor: 'user', label: 'Sizes' },
      B: { actor: 'user', label: 'Regions' },
      C: { actor: 'user' },
      D: { actor: 'user' },
      E: { actor: 'user' },
    },
    encodings: [
      { viewId: 'A', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } },
      { viewId: 'B', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
      { viewId: 'C', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
      { viewId: 'D', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
      { viewId: 'E', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
    ],
    links: [
      { source: 'A', kind: 'interval', target: 'B', response: 'filter' },
      { source: 'A', kind: 'interval', target: 'C', response: 'highlight' },
      { source: 'A', kind: 'interval', target: 'D', response: 'navigate' },
      { source: 'A', kind: 'interval', target: 'E', response: 'mirror' },
      { source: 'B', kind: 'point', target: 'C', response: 'filter' },
      { source: 'B', kind: 'point', target: 'D', response: 'filter', onClear: 'leave' },
      { source: 'B', kind: 'point', target: 'E', response: 'filter', onClear: 'excludeAll' },
    ],
    linkDefault: 'none',
  } as unknown as DashboardDef;
}
