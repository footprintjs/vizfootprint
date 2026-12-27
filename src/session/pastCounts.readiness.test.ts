/**
 * A COUNT THAT COULD NOT BE READ NEVER PASSES A MINIMUM. An analysis with a
 * `minPoints` floor is judged against the selected count; where that count is
 * `null` — not judged (the data was replaced since this position) or refused
 * by the engine, one rule for both — the analysis is NOT `ready`, `blockedBy`
 * is absent (nothing failed the guard, nothing passed it) and
 * `guardNotJudged` says why. Through the session, and through the screen's
 * readiness panel, which then offers no run.
 *
 * | # | where                               | the count            | readiness                                         |
 * |---|-------------------------------------|----------------------|---------------------------------------------------|
 * | 1 | the commit (3 North rows, floor 4)  | 3                    | `guard-failed`                                    |
 * | 2 | the head after the data is replaced | 1                    | `guard-failed`                                    |
 * | 3 | back at the commit after that       | `null`, not judged   | not ready, `guardNotJudged: 'data-replaced'`      |
 * | 4 | an engine that refuses the count    | `null`, refused      | not ready, `guardNotJudged: 'count-refused'`      |
 * | 5 | the same, an analysis with no floor | `null`               | ready (there is no guard to judge)                |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import { memoryProvider, type DataProvider, type Row } from '../data/index.js';
import { linkedDef, person, SALES } from './rowCount.fixture.js';
import type { DispatchAction, InteractionSession } from './index.js';
import { allCalculations } from '../calculations/index.js';

const FLOORED = { reg: { builtin: 'regression', x: 'units', y: 'price', minPoints: 4 }, revenue: { builtin: 'formula', expression: 'units * price', name: 'revenue', table: 'sales' } };
const pickB = (region: string): DispatchAction => ({ verb: 'select', viewId: 'B', field: 'region', value: region, cause: person('pick') });
const brushA: DispatchAction = { verb: 'filter', viewId: 'A', field: 'units', range: [10, 40], cause: person('brush') };

async function act(s: InteractionSession, action: DispatchAction): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}
async function readiness(s: InteractionSession): Promise<unknown> {
  const o = await s.overview();
  return { selectedRowCount: o.selectedRowCount, analyses: o.analyses.map(({ id, ready, blockedBy, guardNotJudged, selectedRows }) => ({ id, ready, blockedBy, guardNotJudged, selectedRows })) };
}

describe('a minimum-points guard over a count that could not be read', () => {
  it('rows 1–3: blocked at the commit and at the head; back at the commit after a replacement, not ready and not judged', async () => {
    let current = { rows: SALES as readonly Row[], version: 'v1' };
    const carrier: SourceAdapter = {
      via: 'http',
      open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
    };
    const def = { ...linkedDef(), data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales' }, key: 'id' } }, analyses: FLOORED } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const pick = await act(s, pickB('North'));
    expect(await readiness(s)).toEqual({ selectedRowCount: 3, analyses: [{ id: 'reg', ready: false, blockedBy: 'guard-failed', guardNotJudged: undefined, selectedRows: 3 }, { id: 'revenue', ready: true, blockedBy: undefined, guardNotJudged: undefined, selectedRows: 3 }] });
    await act(s, brushA);
    current = { rows: SALES.slice(0, 6), version: 'v2' };
    await dash.refresh(['sales']);
    expect(await readiness(s)).toMatchObject({ analyses: [{ id: 'reg', ready: false, blockedBy: 'guard-failed' }, { id: 'revenue', ready: true }] });
    s.seek(pick);
    expect(await readiness(s)).toEqual({ selectedRowCount: null, analyses: [{ id: 'reg', ready: false, blockedBy: undefined, guardNotJudged: 'data-replaced', selectedRows: undefined }, { id: 'revenue', ready: true, blockedBy: undefined, guardNotJudged: undefined, selectedRows: undefined }] });
  });

  it('rows 4–5: an engine that refuses the count: the floored analysis is not ready (`count-refused`); one with no floor stays ready', async () => {
    const real = memoryProvider(SALES, { tableName: 'sales' });
    let refusing = false;
    const provider: DataProvider = {
      ...real,
      evaluate: async (table, clause, options) =>
        options?.mode === 'count' && refusing && clause !== null ? { ok: false, engine: 'memory', operation: 'evaluate', reason: 'no-backend-connection', detail: 'the test refuses counts' } : real.evaluate(table, clause, options),
    };
    const s = buildDashboard({ ...linkedDef(), analyses: FLOORED } as unknown as DashboardDef, { analyses: allCalculations, providers: { sales: provider } }).createSession();
    await act(s, pickB('North'));
    refusing = true;
    expect(await readiness(s)).toEqual({ selectedRowCount: null, analyses: [{ id: 'reg', ready: false, blockedBy: undefined, guardNotJudged: 'count-refused', selectedRows: undefined }, { id: 'revenue', ready: true, blockedBy: undefined, guardNotJudged: undefined, selectedRows: undefined }] });
  });
});
