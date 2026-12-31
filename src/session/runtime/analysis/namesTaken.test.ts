/**
 * WHICH NAMES THE NAME RULE IS ASKED ABOUT: those that the act takes. A column that its table keeps for itself is a gap beside
 * the others, whoever cut that table, and the rule reads a path once, however many columns an act lands.
 */
import { describe, expect, it, vi } from 'vitest';
import { flowChart } from 'footprintjs';
import type { ColumnsOutput } from '../../../analysis/index.js';
import { allCalculations, defineAnalysis, type DataRow } from '../../../calculations/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { buildDashboard, type BuiltinAnalysisDecl } from '../../../def/index.js';
import type { InteractionSession } from '../../index.js';
import type { AnalysisAct } from '../../namespaces.js';
import { NameLedger } from '../../names/ledger.js';
import { refusalNow } from '../../refusalNow.js';

type Made = Awaited<ReturnType<InteractionSession['declareAnalysis']>>;
const by = (who: Actor): Cause => ({ requestedBy: who, computedBy: who });
const rows = (...cells: readonly object[]) => cells as unknown as DataRow[];
const RIDES = rows({ id: 'r1', m: 1 }, { id: 'r2', m: 2 }, { id: 'r3', m: 3 });
const NEXT = rows({ id: 'e1', from: 'r1', to: 'r2' }, { id: 'e2', from: 'r2', to: 'r3' });

/** Rides and which one follows which. `perRide`: the dashboard declares that table too, and `next` then speaks of its rows. */
function session({ rides = RIDES, perRide }: { readonly rides?: DataRow[]; readonly perRide?: DataRow[] } = {}): InteractionSession {
  const of = perRide === undefined ? 'rides' : 'per_ride';
  const relations = ['from', 'to'].map((column) => ({ from: { table: 'next', column }, to: { table: of, column: 'id' } }));
  const data = { rides: { rows: rides, key: 'id' }, next: { rows: NEXT, key: 'id' }, ...(perRide === undefined ? {} : { per_ride: { rows: perRide, key: 'id' } }) };
  return buildDashboard({ data, relations, actors: {}, defaultTable: 'rides' }, { analyses: allCalculations }).createSession();
}
/** One row a ride, with the sum of `m` under each of these names. */
const cut = (...names: readonly string[]): BuiltinAnalysisDecl => ({ builtin: 'aggregate', table: 'rides', name: 'per_ride', ops: 1, groupBy: ['id'], measures: names.map((as) => ({ as, expr: { op: 'sum', args: [{ col: 'm' }] } })) });
const layout = (table: string, xColumn: string, yColumn: string): BuiltinAnalysisDecl => ({ builtin: 'layout', algo: 'layered', table, edges: 'next', from: 'from', to: 'to', xColumn, yColumn });
const code = (...names: readonly string[]) => defineAnalysis<unknown, ColumnsOutput>({
  id: 'K',
  kind: 'transform',
  produces: 'columns',
  inputs: [],
  build: () => flowChart<Record<string, unknown>>('answer', (scope) => { for (const name of names) scope.$setValue(name, [7, 7, 7]); }, 'answer').build(),
  toRunInput: () => ({}),
  readOutput: () => ({ ok: true, output: { as: 'columns', table: 'per_ride', columns: Object.fromEntries(names.map((name) => [name, { type: 'int' }])) } }),
});
async function column(s: InteractionSession, name: string, table = 'per_ride'): Promise<unknown> {
  const answer = await s.viewQuery({ table, columns: [name], limit: 9 });
  return answer.ok ? answer.rows.map((row) => row[name]) : 'nothing';
}
const said = ({ commit }: Made): AnalysisAct | undefined => commit?.value as AnalysisAct | undefined;

describe('an agent’s act that also computes a column which the table has itself', () => {
  it.each(['user', 'agent'] as const)('by code: it lands the others, where that is a measure of a table that the %s cut', async (who) => {
    const s = session();
    await s.declareAnalysis('T', { def: cut('total'), cause: by(who) });
    const made = await s.declareAnalysis('K', { def: code('total', 'y'), cause: by('agent'), table: 'per_ride' });
    expect([said(made), made.gap?.detail]).toEqual([{ id: 'K', table: 'per_ride', lands: ['y'], declaredBy: 'agent' }, expect.stringContaining('over the declared source column "total"')]);
    expect([await column(s, 'total'), await column(s, 'y')]).toEqual([[1, 2, 3], [7, 7, 7]]);
  });

  /** Somebody had cut `per_ride` with the measures `total` and `mine`. The dashboard has come to declare that table, with `total` in it. */
  async function declaredByNow(who: Actor = 'user'): Promise<InteractionSession> {
    const s = session();
    await s.declareAnalysis('T', { def: cut('total', 'mine'), cause: by(who) });
    const again = session({ perRide: rows({ id: 'r1', total: 5 }, { id: 'r2', total: 5 }, { id: 'r3', total: 5 }) });
    expect(await again.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, filed: 1 });
    return again;
  }
  it('by a record: whoever asks first whether it may land hears the same', async () => {
    const landed = expect.stringContaining('over the declared source column "total"') as unknown;
    const kept = (name: string) => expect.stringContaining(`would land column "${name}" on table "per_ride", which analysis "T" holds, which a user's act declared`) as unknown;
    for (const [y, lands, why] of [['up', ['up'], landed], ['mine', undefined, kept('mine')], ['id', undefined, kept('total')]] as const) {
      const s = await declaredByNow();
      const act = { def: layout('per_ride', 'total', y), cause: by('agent'), table: 'per_ride' };
      const asked = await refusalNow(s, async (on) => { const { commit, gap } = await on.declareAnalysis('K', act); return { ok: commit !== undefined, gap }; });
      const made = await s.declareAnalysis('K', act);
      expect([said(made)?.lands, made.gap?.detail]).toEqual([lands, why]);
      expect(asked?.gap?.detail).toBe(lands === undefined ? made.gap!.detail : undefined);
    }
  });
  it('a person’s measure stays theirs there, and its name with it', async () => {
    const s = await declaredByNow();
    for (const [name, gap] of [['mine', expect.stringContaining('which analysis "T" holds')], ['free', undefined]] as const) {
      expect((await s.declareAnalysis('K', { def: { builtin: 'formula', expression: 'total', name, table: 'per_ride' }, cause: by('agent'), table: 'per_ride' })).gap?.detail).toEqual(gap);
    }
  });
  it('an agent’s measure is still its own where that table is made again: another act hears the same as before', async () => {
    const s = session();
    await s.declareAnalysis('T', { def: cut('total'), cause: by('agent') });
    const again = session();
    expect(await again.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, filed: 0 });
    const alike = { def: { builtin: 'formula', expression: 'total', name: 'Total', table: 'per_ride' }, cause: by('agent'), table: 'per_ride' } as const;
    const [before, now] = [await s.declareAnalysis('K', alike), await again.declareAnalysis('K', alike)];
    expect([before.gap?.detail, now.gap?.detail]).toEqual([expect.stringContaining('which reads like column "total" on table "per_ride", which analysis "T" holds'), before.gap?.detail]);
  });
  it.each(['user', 'agent'] as const)('an agent’s measure is held for nobody there: the %s’s column of that name took nothing from it', async (who) => {
    const s = await declaredByNow('agent');
    const made = await s.declareAnalysis('K', { def: { builtin: 'formula', expression: 'total', name: 'mine', table: 'per_ride' }, cause: by(who), table: 'per_ride' });
    expect([made.materialized, said(made)?.supersedes, await column(s, 'mine')]).toEqual([['mine'], undefined, [5, 5, 5]]);
  });
});

it('a record says which of its columns it landed where the table holds another one, and makes no more where the table does not hold it any more', async () => {
  const s = session();
  const made = await s.declareAnalysis('K', { def: layout('rides', 'm', 'up'), cause: by('user') });
  expect([said(made)?.lands, made.gap?.detail]).toEqual([['up'], expect.stringContaining('over the declared source column "m"')]);
  const again = session({ rides: rows({ id: 'r1' }, { id: 'r2' }, { id: 'r3' }) });
  expect(await again.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, filed: 0 });
  expect([await column(again, 'm', 'rides'), await column(again, 'up', 'rides')]).toEqual(['nothing', await column(s, 'up', 'rides')]);
});

it('the path is read once for each table that an act lands on, and not once for each column', async () => {
  const s = session();
  const read = vi.spyOn(NameLedger.prototype, 'held');
  const readsOf = async (def: BuiltinAnalysisDecl): Promise<number> => {
    read.mockClear();
    expect((await s.declareAnalysis('T', { def, cause: by('agent') })).gap).toBeUndefined();
    return read.mock.calls.length;
  };
  const many = Array.from({ length: 40 }, (_, i) => `m${i}`);
  expect(await readsOf(cut(...many))).toBe(await readsOf(cut('m0')));
  read.mockRestore();
});
