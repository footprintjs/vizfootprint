/**
 * "Data moved" only for a table the dashboard READS. Every commit stamps every
 * sourced table's version (the record holds what the dashboard held), but the
 * commit log marks a commit `dataMoved` only for a table something reads: a
 * view or layer over it, the parent of a derived table one draws, or an end of
 * a declared relation. The session says which sourced tables nothing reads
 * (`TableInfo.unread`), and `movedSince` skips them.
 *
 * | # | dashboard                                              | refreshed | commits marked |
 * |---|--------------------------------------------------------|-----------|----------------|
 * | 1 | `sales` drawn; `lookup` sourced, no view, no relation  | `lookup`  | none; `lookup` is `unread` |
 * | 2 | the same, with a relation `lookup` → `sales`           | `lookup`  | both, naming `lookup` |
 * | 3 | `cells` (not the default table) drawn by no view, the base of `by_disease`, which a layer draws | `cells` (the derived table is dropped) | both commits, naming `cells` |
 * | 4 | 1, then `sales` refreshed too                          | `sales`   | both, naming `sales` only |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboardAsync, layerAddress, type DashboardDef, type SourceAdapter } from 'vizfootprint/def';
import { createSessionView, sessionSource } from './sessionView.js';
import { allCalculations } from 'vizfootprint/calculations';

type Cur = Record<string, { rows: readonly Record<string, unknown>[]; version: string }>;
const carrierOver = (cur: Cur): SourceAdapter => ({
  via: 'http',
  open: async (_d, ctx) => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: cur[ctx.table]!.rows.map((r) => ({ ...r })), version: cur[ctx.table]!.version, retrievedAt: 'now' }), close: async () => {} }),
});
const http = (at: string) => ({ source: { format: 'rows', via: 'http', at: `https://x.test/${at}` }, key: 'id' });
const cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' } as const;
const SALES = [{ id: 's1', region: 'North', code: 'a' }, { id: 's2', region: 'South', code: 'b' }, { id: 's3', region: 'North', code: 'a' }];

async function salesAndLookup(relations: DashboardDef['relations'] = []) {
  const cur: Cur = { sales: { rows: SALES, version: 'v1' }, lookup: { rows: [{ id: 'a', x: 1 }, { id: 'b', x: 2 }], version: 'L1' } };
  const def = {
    meta: { title: 'moved' },
    data: { sales: http('s'), lookup: http('l') },
    defaultTable: 'sales',
    actors: { bar: { actor: 'user' } },
    encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } }],
    ...(relations !== undefined && relations.length > 0 ? { relations } : {}),
  } as unknown as DashboardDef;
  const dash = await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrierOver(cur)] });
  const s = dash.createSession();
  const view = createSessionView(sessionSource(s));
  await s.dispatch({ verb: 'select', viewId: 'bar', field: 'region', value: 'North', cause });
  await s.dispatch({ verb: 'select', viewId: 'bar', field: 'region', value: 'South', cause });
  const marks = async () => {
    await view.refresh();
    return view.getState().commits.map((c) => [c.dataMoved, c.moved?.map((m) => m.table)]);
  };
  const unread = async () => {
    await view.refresh();
    return (view.getState().tables ?? []).filter((t) => t.unread === true).map((t) => t.name);
  };
  return { cur, dash, marks, unread };
}

describe('a commit is marked "data moved" only for a table the dashboard reads', () => {
  it('row 1: a sourced table nothing reads is refreshed: no commit is marked, and the table row says `unread`', async () => {
    const { cur, dash, marks, unread } = await salesAndLookup();
    expect(await unread()).toEqual(['lookup']);
    cur['lookup'] = { rows: [{ id: 'a', x: 9 }], version: 'L2' };
    await dash.refresh(['lookup']);
    expect(await marks()).toEqual([[false, undefined], [false, undefined]]);
  });

  it('row 2: the same table at the end of a declared relation is read, so its refresh marks both commits', async () => {
    const { cur, dash, marks, unread } = await salesAndLookup([{ from: { table: 'sales', column: 'code' }, to: { table: 'lookup', column: 'id' } }]);
    expect(await unread()).toEqual([]);
    cur['lookup'] = { rows: [{ id: 'a', x: 9 }], version: 'L2' };
    await dash.refresh(['lookup']);
    expect(await marks()).toEqual([[true, ['lookup']], [true, ['lookup']]]);
  });

  it('row 4: a read table refreshed beside an unread one: the marks name the read table only', async () => {
    const { cur, dash, marks } = await salesAndLookup();
    cur['lookup'] = { rows: [{ id: 'a', x: 9 }], version: 'L2' };
    cur['sales'] = { rows: SALES.slice(0, 2), version: 'v2' };
    await dash.refresh(['lookup', 'sales']);
    expect(await marks()).toEqual([[true, ['sales']], [true, ['sales']]]);
  });

  it('row 3: the base of a derived table a layer draws is read — even after its refresh drops that table', async () => {
    const ROWS = [{ id: 'a', disease: 'flu', cases: 10 }, { id: 'b', disease: 'measles', cases: 5 }];
    const cur: Cur = { main: { rows: [{ id: 'm1' }], version: 'm1' }, cells: { rows: ROWS, version: 'c1' } };
    const def = {
      meta: { title: 'derived' },
      data: { main: http('m'), cells: http('c') },
      defaultTable: 'main', // the frame view resolves to the default table, so `cells` is read only through the layer's derived table
      actors: { bars: { actor: 'user' } },
      analyses: { byDisease: { builtin: 'aggregate', table: 'cells', name: 'by_disease', ops: 1, groupBy: ['disease'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] } },
      encodings: [{ viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], layers: [{ layerId: 'agg', table: 'by_disease', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'disease', y: 'total' } }] }],
    } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrierOver(cur)] });
    const s = dash.createSession();
    const view = createSessionView(sessionSource(s));
    await s.declareAnalysis('byDisease', { table: 'cells', cause });
    await s.dispatch({ verb: 'select', viewId: layerAddress('bars', 'agg'), field: 'disease', value: 'flu', cause });
    cur['cells'] = { rows: ROWS.slice(0, 1), version: 'c2' };
    await dash.refresh(['cells']);
    await view.refresh();
    expect((view.getState().tables ?? []).filter((t) => t.unread === true)).toEqual([]);
    expect(view.getState().commits.map((c) => c.moved?.map((m) => m.table))).toEqual([['cells'], ['cells']]);
  });
});
