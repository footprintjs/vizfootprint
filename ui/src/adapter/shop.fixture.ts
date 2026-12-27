/** A small shop whose places are inside departments and areas, and a list of faults beside it, for the tests of going inside a box. */
import { expect, vi } from 'vitest';
import { buildDashboard, type DashboardDef } from 'vizfootprint/def';
import type { Row } from 'vizfootprint/data';
import type { InteractionSession } from 'vizfootprint/session';
import { createSessionView, sessionSource, type SessionView } from './sessionView.js';
import type { NetworkInside, NetworkInsideState } from './networkInside.js';
import { allCalculations } from 'vizfootprint/calculations';

export const PLACES: readonly Row[] = [
  { place: 'door', area: 'front', dept: null, size: 1 },
  { place: 'till', area: 'front', dept: 'sales', size: 2 },
  { place: 'oven', area: 'back', dept: 'bakery', size: 3 },
  { place: 'mixer', area: 'back', dept: 'bakery', size: 1 },
  { place: 'shelf', area: 'back', dept: 'store', size: 2 },
  { place: 'van', area: null, dept: null, size: 5 },
];
export const ASKS: readonly Row[] = [['till', 'oven'], ['till', 'shelf'], ['oven', 'shelf'], ['mixer', 'oven'], ['van', 'shelf']].map(([from, to], at) => ({ ask: `ask${at}`, from, to }));
export const FAULTS: readonly Row[] = [['f1', 'oven'], ['f2', 'oven'], ['f3', 'till'], ['f4', 'shelf'], ['f5', 'mixer']].map(([fault, place]) => ({ fault, place }));
export const VIEWS = { nodes: 'map~places', edges: 'map~asks' } as const;
export const REQUEST = { views: VIEWS, columns: { source: 'from', target: 'to' }, directed: true } as const;
export const CAUSE = { requestedBy: 'user', computedBy: 'user' } as const;

type Table = DashboardDef['data'][string];
/** The dashboard. `places` and `asks` replace a whole table, for a test that needs another key, another source or no levels. */
export function shopDef({ places = { rows: PLACES, key: 'place', levels: ['area', 'dept'] } as Table, asks = { rows: ASKS, key: 'ask' } as Table } = {}): DashboardDef {
  return {
    data: { places, asks, faults: { rows: FAULTS, key: 'fault' } },
    relations: [
      { from: { table: 'asks', column: 'from' }, to: { table: 'places', column: 'place' }, end: 'source' },
      { from: { table: 'asks', column: 'to' }, to: { table: 'places', column: 'place' }, end: 'target' },
      { from: { table: 'faults', column: 'place' }, to: { table: 'places', column: 'place' } },
    ],
    actors: { map: { actor: 'user' }, faults: { actor: 'user' } },
    capabilities: [{ viewId: 'map', canProbe: true, encodings: ['point', 'interval', 'match', 'cell', 'neighbourhood'] }],
    encodings: [
      { viewId: 'map', chartKind: 'network', channels: ['x', 'y'], layers: [
        { layerId: 'places', table: 'places', chartKind: 'point', channels: ['x', 'y'] },
        { layerId: 'asks', table: 'asks', chartKind: 'line', channels: ['x', 'y'] },
      ] },
      { viewId: 'faults', chartKind: 'table', channels: ['x'], layers: [{ layerId: 'rows', table: 'faults', chartKind: 'table', channels: ['x'], initial: { x: 'place' } }] },
    ],
    defaultTable: 'places',
  };
}

export function openShop(def: DashboardDef = shopDef()) {
  const session = buildDashboard(def, { analyses: allCalculations }).createSession({ as: 'user' });
  const view = createSessionView(sessionSource(session), { as: 'user' });
  return { session, view, ...doing(session, view) };
}
export function doing(session: InteractionSession, view: SessionView) {
  return {
    /** One ordinary select on the node layer, and the view that saw it. Answers its commit. */
    async pick(field: string, value: unknown) {
      const landed = await session.dispatch({ verb: 'select', viewId: VIEWS.nodes, field, ...(Array.isArray(value) ? { values: value as unknown[] } : { value }), cause: { ...CAUSE, intent: 'test' } } as never);
      expect(landed).toMatchObject({ ok: true });
      await view.refresh();
      return (landed as { commit: { id: string } }).commit.id;
    },
    /** The faults on screen: the table that follows. */
    async faults() {
      const answer = await session.viewQuery({ viewId: 'faults~rows' });
      expect(answer).toMatchObject({ ok: true });
      return (answer as { rows: readonly Row[] }).rows.map(({ fault }) => fault);
    },
  };
}
type Settled = Exclude<NetworkInsideState, { status: 'loading' }>;
/** Wait until the reader has an answer for the view as it stands. */
export const settled = (inside: NetworkInside): Promise<Settled> => vi.waitFor(() => {
  const now = inside.getState();
  expect(now.status).not.toBe('loading');
  return now as Settled;
}, { interval: 1 });
export async function mapIn(inside: NetworkInside) {
  const now = await settled(inside);
  expect(now).not.toHaveProperty('rejected');
  return now as Extract<NetworkInsideState, { status: 'ready' }>;
}
