/** A network layer may bind any column on the kind and the caption of its edges, as it could before a chart drew them. */
import { describe, expect, it } from 'vitest';
import { acceptsOf, buildDashboard, whatFits } from './index.js';
import type { DashboardDef } from './index.js';

const TRIPS = [
  { trip: 't1', from: 'mill', to: 'shop', fx: 0, fy: 0, tx: 1, ty: 1, how: 'van', weight: 12, day: new Date(Date.UTC(2026, 2, 1)), paid: true },
  { trip: 't2', from: 'shop', to: 'mill', fx: 1, fy: 1, tx: 0, ty: 0, how: 'bike', weight: 3, day: new Date(Date.UTC(2026, 2, 2)), paid: false },
];
const COLUMNS = { trip: { type: 'string' }, how: { type: 'string' }, weight: { type: 'number' }, day: { type: 'date' }, paid: { type: 'boolean' } } as const;
const ENDS = { source: 'from', target: 'to', sourceX: 'fx', sourceY: 'fy', targetX: 'tx', targetY: 'ty' };

const trips = (more: Record<string, string>, columns: DashboardDef['data'][string]['columns']): DashboardDef => {
  const initial = { ...ENDS, ...more };
  return {
    data: { trips: { rows: TRIPS, key: 'trip', ...(columns && { columns }) } },
    actors: { map: { actor: 'user' } }, defaultTable: 'trips',
    encodings: [{ viewId: 'map', chartKind: 'network', channels: ['x'], layers: [{ layerId: 'trips', table: 'trips', chartKind: 'network', channels: Object.keys(initial), initial }] }],
  } as unknown as DashboardDef;
};

describe.each(['kind', 'label'])('the %s of an edge', (channel) => {
  it.each(Object.keys(COLUMNS))('takes the column %s, declared or not: it builds, lints clean and fits', async (field) => {
    for (const columns of [COLUMNS, undefined]) expect(await buildDashboard(trips({ [channel]: field }, columns as never)).lint()).toEqual([]);
    const fits = whatFits({ columns: Object.entries(COLUMNS).map(([name, { type }]) => ({ name, type })), chartKind: 'network', channels: [channel], viewId: 'map~trips' });
    expect(acceptsOf(fits)[channel]).toContain(field);
  });
});
