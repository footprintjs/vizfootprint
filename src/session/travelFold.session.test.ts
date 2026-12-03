/**
 * WHAT A TRAVEL IS FOLDED OVER — the engine's part of a relation travel
 * (`session.ts` · `foldTravel`) is one fold per landing commit and near
 * column, and every input to it is read off the record: the clause the commit
 * landed, the columns at that commit, and the rows that commit names. So the
 * walk, a seek back and a replay of the exported log fold one clause to one
 * set. `./travelReplay.session.test.ts` holds the reading side and the
 * generated property; this file pins each input of the fold.
 *
 * | case | before this fix | after (live and replayed) |
 * |---|---|---|
 * | E1 a growing table: brush, rows arrive, brush at the head, seek back, brush there (a branch) | live R~L 2 rows (folded over the cursor's 4 rows); replay 4 rows (the commit's 6) | 4 rows on both: folded over the 6 rows its commit names |
 * | E2 the same log read at every commit, synchronously and after an engine-side door | differs at the branch | equal at every commit |
 * | E3 a brush at the head, then rows arrive with no commit | live, after an engine-side door: folded over all 6; replay: all 6 | both: the 4 rows its commit names (a later selection folds the new rows) |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboardAsync } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import { serializeLog } from '../log/index.js';
import type { DispatchAction, InteractionSession } from './index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
type Row = Record<string, unknown>;

/** A carrier over rows the test moves; each move is a new version, read by `dash.refresh`. */
function carrierOf(first: Record<string, readonly Row[]>): { readonly carrier: SourceAdapter; readonly land: (table: string, rows: readonly Row[]) => void } {
  const current: Record<string, { rows: readonly Row[]; version: number }> = Object.fromEntries(Object.entries(first).map(([t, rows]) => [t, { rows, version: 1 }]));
  const carrier: SourceAdapter = {
    via: 'http',
    open: async (_decl, ctx) => ({
      capabilities: { live: false, pushdown: false as const },
      snapshot: async () => ({ rows: current[ctx.table]!.rows.map((r) => ({ ...r })), version: `v${current[ctx.table]!.version}`, retrievedAt: 'now' }),
      close: async () => {},
    }),
  };
  return { carrier, land: (table, rows) => { current[table] = { rows, version: current[table]!.version + 1 }; } };
}

const brush = (range: [number, number]): DispatchAction => ({ verb: 'filter', viewId: 'A', field: 'units', range, cause });
async function act(s: InteractionSession, a: DispatchAction): Promise<string> {
  const r = await s.dispatch(a);
  expect(r.ok, JSON.stringify(r)).toBe(true);
  return s.cursor()!;
}
const travelledKeys = (s: InteractionSession): unknown => s.clausesFor('R~L').map((c) => (c.via !== undefined ? c.clause : `${c.clause.kind} (not travelled)`));
async function layerRows(s: InteractionSession): Promise<unknown> {
  const q = await s.viewQuery({ viewId: 'R~L' });
  return q.ok ? q.rows.map((r) => r['k']) : q;
}

// ── E: a growing table ──────────────────────────────────────────────────────

const FIRST: readonly Row[] = [{ id: 'a', units: 12, k: 'k1' }, { id: 'b', units: 30, k: 'k2' }, { id: 'c', units: 7, k: 'k1' }, { id: 'd', units: 22, k: 'k3' }];
const MORE: readonly Row[] = [{ id: 'e', units: 25, k: 'k4' }, { id: 'f', units: 26, k: 'k5' }];

/** `sales` is the default table, served by a `growing` source; a layer R~L over `regions`; `sales.k → regions.k`. */
function growingDef(): DashboardDef {
  return {
    meta: { title: 'growing travel' },
    data: {
      sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales', arrival: 'growing' }, key: 'id' },
      regions: { rows: ['k1', 'k2', 'k3', 'k4', 'k5'].map((k, i) => ({ k, zone: `Z${i}` })), key: 'k' },
    },
    defaultTable: 'sales',
    actors: { A: { actor: 'user' }, R: { actor: 'user' } },
    encodings: [
      { viewId: 'A', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'units' } },
      { viewId: 'R', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'L', table: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'zone' } }] },
    ],
    links: [{ source: 'A', kind: 'interval', target: 'R~L', response: 'filter' }],
    linkDefault: 'none',
    relations: [{ from: { table: 'sales', column: 'k' }, to: { table: 'regions', column: 'k' } }],
  } as unknown as DashboardDef;
}

describe('E a growing table: a travel is folded over the rows its own commit names', () => {
  it('E1/E2 brush, rows arrive, brush at the head, seek back, brush there: the branch travels the 6 rows it was stamped with, live and replayed, at every commit', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { sources: [carrier] });
    const s = dash.createSession();
    const b1 = await act(s, brush([0, 15]));
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    await act(s, brush([5, 15]));
    s.seek(b1);
    const b3 = await act(s, brush([20, 40]));
    expect(s.log.records.find((r) => r.id === b3)?.extents).toEqual({ sales: 6 });
    // the walk, straight after the act: b, d, e and f are under the brush, so k2…k5 travel
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]);
    expect(await layerRows(s)).toEqual(['k2', 'k3', 'k4', 'k5']);

    const f = (await buildDashboardAsync(d, { sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    for (const rec of s.log.records) {
      s.seek(rec.id);
      f.seek(rec.id);
      expect(travelledKeys(f), `synchronous, at ${rec.id}`).toEqual(travelledKeys(s));
      expect(await layerRows(f), `viewQuery, at ${rec.id}`).toEqual(await layerRows(s));
      await Promise.all([s.overview(), f.overview()]);
      expect(travelledKeys(f), `after an engine-side door, at ${rec.id}`).toEqual(travelledKeys(s));
    }
    s.seek(b1);
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k1'] }]); // the first brush, over its own 4 rows
  });

  it('E3 a brush at the head, then rows arrive with no commit: the travel stays over the 4 rows its commit names, live and replayed — a later selection folds the new rows', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { sources: [carrier] });
    const s = dash.createSession();
    await act(s, brush([20, 40]));
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    await s.overview(); // an engine-side door folds the moved version again, over the commit's extent
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3'] }]);
    const f = (await buildDashboardAsync(d, { sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    expect(travelledKeys(f)).toEqual(travelledKeys(s));
    await act(s, brush([20, 40])); // the same brush, landed again: its commit names 6 rows
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]);
  });
});
