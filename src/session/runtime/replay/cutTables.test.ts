/**
 * A STEP OVER A TABLE THAT ANOTHER STEP CUT COMES BACK WITH ITS LOG.
 *
 * A summary is a table on the path that cut it, so a formula, a clustering or a
 * second summary may read it. The replay cuts that table again before it gets to
 * them. It used to know only the tables of the dashboard, and refused the whole
 * log: a session that held one such step could not be opened again.
 */
import { describe, expect, it } from 'vitest';
import type { DataRow } from '../../../analysis/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import type { CommitRecord } from '../../../log/index.js';
import { openOrderedHistory, restoreOrderedHistory, type DeclareAnalysisOptions, type InteractionSession } from '../../index.js';
import { CutTables } from './cutTables.js';
import { allCalculations } from '../../../calculations/index.js';

const DEF: DashboardDef = {
  data: {
    stops: {
      rows: [
        { id: 'a', region: 'north', kind: 'bus', minutes: 120 },
        { id: 'b', region: 'south', kind: 'bus', minutes: 30 },
        { id: 'c', region: 'south', kind: 'tram', minutes: 50 },
      ] as unknown as DataRow[],
      key: 'id',
    },
  },
  actors: { sheet: { actor: 'user', label: 'The sheet' } },
  defaultTable: 'stops',
};
const by = (requestedBy: Actor): Cause => ({ requestedBy, computedBy: requestedBy });
const sum = (as: string, col: string) => ({ as, expr: { op: 'sum', args: [{ col }] } }) as const;
const CUT = { builtin: 'aggregate', name: 'by_region', ops: 1, groupBy: ['region'], measures: [sum('total', 'minutes')] } as const;
const TWICE = { builtin: 'formula', expression: 'total * 2', name: 'twice' } as const;

type Run = readonly [string, DeclareAnalysisOptions];
const cut: Run = ['cut', { def: CUT, cause: by('user') }];
const twice: Run = ['twice', { def: TWICE, table: 'by_region', cause: by('user') }];

const fresh = (): InteractionSession => buildDashboard(DEF, { analyses: allCalculations }).createSession();
async function land(s: InteractionSession, ...runs: readonly Run[]): Promise<string[]> {
  const ids: string[] = [];
  for (const [id, opts] of runs) ids.push((await s.declareAnalysis(id, opts)).commit!.id);
  return ids;
}
/** Every table at the cursor with its rows: what a reader sees there. */
async function seen(s: InteractionSession): Promise<unknown> {
  const out: Record<string, unknown> = {};
  for (const table of s.tablesAt()) {
    const read = await s.viewQuery({ table, limit: 20 });
    out[table] = read.ok ? read.rows : read.rejected;
  }
  return out;
}
const wire = (s: InteractionSession): string => JSON.stringify(s.log.records);

describe('a step over a table another step cut', () => {
  it.each<[string, Run, unknown]>([
    ['a formula', twice, { by_region: [{ region: 'north', total: 120, twice: 240 }, { region: 'south', total: 80, twice: 160 }] }],
    ['a formula an assistant wrote, which names the table only on its act', ['twice', { def: TWICE, table: 'by_region', cause: by('agent') }], { by_region: [{ twice: 240 }, { twice: 160 }] }],
    ['a clustering', ['groups', { def: { builtin: 'clustering', column: 'total', k: 2, outColumn: 'group', table: 'by_region' }, table: 'by_region', cause: by('user') }], { by_region: [{ region: 'north', group: expect.any(Number) as unknown as number }, { region: 'south', group: expect.any(Number) as unknown as number }] }],
    ['a derived column', ['share', { def: { builtin: 'derive', table: 'by_region', name: 'share', column: { ops: 1, kind: 'row', expr: { op: 'div', args: [{ col: 'total' }, { lit: 200 }] } } }, table: 'by_region', cause: by('user') }], { by_region: [{ share: 0.6 }, { share: 0.4 }] }],
    ['a summary cut again under its own name', ['cut', { def: { ...CUT, groupBy: [], measures: [sum('total', 'total')] }, table: 'by_region', cause: by('user') }], { by_region: [{ total: 200 }] }],
    ['a summary of the summary', ['all', { def: { ...CUT, name: 'everything', groupBy: [], measures: [sum('minutes', 'total')] }, table: 'by_region', cause: by('user') }], { everything: [{ minutes: 200 }] }],
  ])('comes back with the values it had: %s', async (_, run, values) => {
    const s = fresh();
    await land(s, cut, run);
    expect(await seen(s)).toMatchObject(values as object); // the walk is what it should be, before the replay is asked to equal it

    const again = fresh();
    expect(await again.replay(wire(s))).toMatchObject({ ok: true, landed: 2, reran: 2, filed: 0 });
    expect(await seen(again)).toEqual(await seen(s));
  });

  it('reads the table as its own path had cut it, where two paths cut one name', async () => {
    const s = fresh();
    const start = (await s.dispatch({ verb: 'annotate', target: '', note: 'start', cause: by('user') })) as { commit: { id: string } };
    const [, left] = await land(s, cut, twice);
    s.seek(start.commit.id);
    const [, right] = await land(s, ['cut', { def: { ...CUT, groupBy: ['kind'] }, cause: by('user') }], twice);

    const again = fresh();
    expect(await again.replay(wire(s))).toMatchObject({ ok: true, reran: 4, filed: 0 });
    for (const tip of [left!, right!]) {
      s.seek(tip);
      again.seek(tip);
      expect(await seen(again)).toEqual(await seen(s));
    }
    expect(await seen(again)).toMatchObject({ by_region: [{ kind: 'bus', twice: 300 }, { kind: 'tram', twice: 100 }] });
  });

  it('comes back through a saved history too', async () => {
    const identity = { stream: 'summary', generation: 'one', dataRevision: 'rows' };
    const history = openOrderedHistory(fresh(), identity);
    await land(history.session, cut, twice);
    const { body, sha256 } = await history.checkpoint();
    const restored = await restoreOrderedHistory(fresh, identity, body, sha256);
    expect(await seen(restored.session)).toEqual(await seen(history.session));
  });
});

describe('a table no earlier step of its path cut', () => {
  /** What the replay says of a log it does not take, with nothing landed. */
  async function refusal(log: readonly CommitRecord[]): Promise<string> {
    const s = fresh();
    const res = await s.replay(log);
    expect(s.log.records).toHaveLength(0);
    return res.ok ? 'replayed' : res.gap.detail;
  }
  const moved = (records: readonly CommitRecord[], id: string, parent: string | null): CommitRecord[] => records.map((r) => (r.id === id ? { ...r, parent } : r));

  it('is refused, with the tables that are there: cut on another path only', async () => {
    const s = fresh();
    const [cutAt, twiceAt] = await land(s, cut, twice);
    expect(await refusal(moved(s.log.records, twiceAt!, null))).toBe(
      `commit #1 "${twiceAt!}" cannot be re-performed: analysis "twice" read table "by_region", which this dashboard does not declare and no earlier step of its path cut — the tables there are stops`,
    );
    // …and where its path cut another one, that one is among them
    await land(s, ['kinds', { def: { ...CUT, name: 'by_kind', groupBy: ['kind'] }, cause: by('user') }]);
    const kinds = s.log.records.at(-1)!;
    const elsewhere = [...moved(s.log.records, kinds.id, null).filter((r) => r.id !== twiceAt), { ...s.log.records.find((r) => r.id === twiceAt)!, parent: kinds.id }];
    expect(elsewhere.map((r) => [r.id, r.parent])).toEqual([[cutAt, null], [kinds.id, null], [twiceAt, kinds.id]]);
    expect(await refusal(elsewhere)).toContain('no earlier step of its path cut — the tables there are stops, by_kind');
  });

  it('is refused in a log written out of order: a step the log has not come to yet cut nothing', async () => {
    const s = fresh();
    await land(s, cut, twice);
    expect(await refusal([...s.log.records].reverse())).toContain('no earlier step of its path cut');
  });

  it('is a gap, and the rest comes back, where the step that cut it could not cut it again', async () => {
    const s = fresh();
    const [cutAt, twiceAt] = await land(s, cut, twice);
    // an id that cannot name a slot: `writeTable` files it and lands nothing
    const log = s.log.records.map((r) => ({ ...r, ...(r.id === cutAt ? { id: 'a@b' } : { parent: 'a@b' }) }));
    const again = fresh();
    expect(await again.replay(log)).toMatchObject({ ok: true, landed: 2, filed: 2 });
    expect(again.gaps().map((g) => [g.code, g.target])).toEqual([['guard-failed', 'by_region'], ['needs-backend-data', 'twice']]);
    expect(again.gaps()[1]!.detail).toBe(`commit ${twiceAt!} ran analysis "twice" over table "by_region", which commit a@b landed and which is not here: column "twice" on table "by_region" is not here either`);
    expect(again.tablesAt()).toEqual(['stops']);
  });
});

describe('CutTables', () => {
  it('answers what each path cut, each name once and the first cut first', () => {
    const cuts = new CutTables();
    cuts.step('a', null, 'one');
    cuts.step('b', 'a', undefined);
    cuts.step('c', 'b', 'two');
    cuts.step('d', 'c', 'one');
    cuts.step('e', 'a', 'three');
    expect([null, 'a', 'b', 'c', 'd', 'e', 'never'].map((id) => [...cuts.at(id)])).toEqual([[], ['one'], ['one'], ['one', 'two'], ['one', 'two'], ['one', 'three'], []]);
  });
});
