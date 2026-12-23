/**
 * AN ANALYSIS STEP CARRIED TO ANOTHER PATH ANSWERS ABOUT THE SAME ROWS.
 *
 * `bringOver` and `adoptPath` run the analysis again on the receiving path. The
 * table it reads is the one the step read, as its commit says
 * (`../../../branches/plans.ts`). It used to be the session's default table,
 * whatever the step had read: the answer said the step was applied, and its
 * numbers were of other rows.
 *
 * What it runs is what is declared under the step's id by then, as before. Where
 * that is a later record for another table, the step is refused
 * (`../analysis/declaration.ts` · `declaredForAnotherTable`).
 */
import { describe, expect, it } from 'vitest';
import type { DataRow } from '../../../analysis/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import { openOrderedHistory, type DeclareAnalysisOptions, type InteractionSession, type OrderedHistory } from '../../index.js';

const DEF: DashboardDef = {
  data: {
    stops: { rows: [{ id: 'a', region: 'north', minutes: 120 }, { id: 'b', region: 'south', minutes: 30 }] as unknown as DataRow[], key: 'id' },
    legs: { rows: [{ id: 'a', region: 'west', minutes: 5 }, { id: 'y', region: 'west', minutes: 7 }] as unknown as DataRow[], key: 'id' },
  },
  actors: { sheet: { actor: 'user', label: 'The sheet' } },
  analyses: {
    cut: { builtin: 'aggregate', name: 'by_region', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] },
    means: { builtin: 'groupBy', by: 'region', measure: 'minutes' },
  },
  defaultTable: 'stops',
};
const DOUBLE = { builtin: 'formula', expression: 'minutes * 2', name: 'double' } as const;
const times = (n: number, table: string) => ({ builtin: 'formula', expression: `minutes * ${n}`, name: 'm', table }) as const;

const by = (requestedBy: Actor): Cause => ({ requestedBy, computedBy: requestedBy });

/** A session on `main`, beside a path `side` that made these runs and nothing else; their commits; and the session's history. */
async function withSide(...runs: readonly (readonly [string, DeclareAnalysisOptions])[]): Promise<{ s: InteractionSession; steps: string[]; history: OrderedHistory }> {
  const history = openOrderedHistory(buildDashboard(DEF).createSession(), { stream: 'steps', generation: 'one', dataRevision: 'rows' });
  const s = history.session;
  const start = (await s.dispatch({ verb: 'annotate', target: '', note: 'start', cause: by('user') })) as { commit: { id: string } };
  await s.dispatch({ verb: 'annotate', target: '', note: 'on main', cause: by('user') });
  expect(s.newPathAt(start.commit.id, 'side').ok).toBe(true);
  const steps: string[] = [];
  for (const [id, opts] of runs) steps.push((await s.declareAnalysis(id, opts)).commit!.id);
  expect(s.switchPath('main').ok).toBe(true);
  return { s, steps, history };
}
const rowsOf = async (s: InteractionSession, table: string, columns?: readonly string[]): Promise<unknown> => {
  const rows = await s.viewQuery({ table, ...(columns === undefined ? {} : { columns: [...columns] }), limit: 10 });
  return rows.ok ? rows.rows : rows.rejected;
};
const LEGS_CUT = [{ region: 'west', total: 12 }];

describe('an analysis step carried to another path', () => {
  it('reads the table the step read, brought over by itself', async () => {
    const { s, steps } = await withSide(['cut', { table: 'legs', cause: by('user') }]);
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: true, recipe: { apply: 'analysis', analysisId: 'cut', table: 'legs' }, commit: { value: { table: 'legs' } } });
    expect(await rowsOf(s, 'by_region')).toEqual(LEGS_CUT);
  });

  it('reads the table the step read, with the rest of its path: an assistant’s column lands beside the rows it was made of', async () => {
    const { s } = await withSide(['mine', { def: DOUBLE, table: 'legs', cause: by('agent') }], ['cut', { table: 'legs', cause: by('user') }]);
    expect(await s.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    expect(await rowsOf(s, 'legs', ['id', 'double'])).toEqual([{ id: 'a', double: 10 }, { id: 'y', double: 14 }]);
    expect(await rowsOf(s, 'by_region')).toEqual(LEGS_CUT);
  });

  it('reads the default table where the step did, and an agent may carry that step too', async () => {
    const { s } = await withSide(['cut', { cause: by('user') }]);
    expect(await s.adoptPath('side', { as: 'agent' })).toMatchObject({ ok: true, applied: 1 });
    expect(await rowsOf(s, 'by_region')).toEqual([{ region: 'north', total: 120 }, { region: 'south', total: 30 }]);
  });

  it('is not carried by an agent over a table that only a person may choose: the step says why, and nothing lands', async () => {
    const { s } = await withSide(['cut', { table: 'legs', cause: by('user') }]);
    const before = s.log.records.length;
    const adopted = await s.adoptPath('side', { as: 'agent' });
    expect(adopted).toMatchObject({ ok: true, applied: 0, skipped: 1, steps: [{ applied: false, skippedReason: expect.stringContaining('an agent runs that analysis as declared, or not at all — it named table "legs"') as unknown as string }] });
    expect(s.log.records).toHaveLength(before);
  });

  it('is carried by an agent over the table it read where an agent declared the analysis', async () => {
    const { s } = await withSide(['mine', { def: DOUBLE, table: 'legs', cause: by('agent') }]);
    expect(await s.adoptPath('side', { as: 'agent' })).toMatchObject({ ok: true, applied: 1, skipped: 0 });
    expect(await rowsOf(s, 'legs', ['id', 'double'])).toEqual([{ id: 'a', double: 10 }, { id: 'y', double: 14 }]);
  });

  it('reads the default table where the step’s commit names none, as an old log may hold it', async () => {
    const { s, steps } = await withSide(['means', { cause: by('user') }]);
    const old = buildDashboard(DEF).createSession();
    expect(await old.replay(s.log.records.map((record) => (record.id === steps[0] ? { ...record, value: null } : record)))).toMatchObject({ ok: true });
    const brought = await old.bringOver(steps[0]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: true, commit: { value: { id: 'means', table: 'stops' } } });
    expect((brought as { recipe: unknown }).recipe).toEqual({ apply: 'analysis', analysisId: 'means' });
  });

  // one id for a column of each table, one on either path
  it.each([
    { carried: 'legs', here: 'stops' },
    { carried: 'stops', here: 'legs' },
  ])('is refused for $carried where its id was declared again for $here: the reason names both, and no row changes', async ({ carried, here }) => {
    const { s, steps, history } = await withSide(['M', { def: times(2, carried), table: carried, cause: by('user') }]);
    const mine = await s.declareAnalysis('M', { def: times(2, here), table: here, cause: by('user') });
    const [rows, acts] = [await rowsOf(s, here, ['id', 'm']), history.length];
    const detail = `analysis "M" was declared again since, for table "${here}"; this step ran it for table "${carried}", so to run it now would not repeat the step — declare what the step ran again on this path, under another id to keep both`;
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'bringOver', target: 'M', detail } });
    // one act on the trail, the refusal; no step, and no row that changed
    expect(history.length).toBe(acts + 1);
    expect(history.at(acts)).toMatchObject({ kind: 'refused', op: 'bringOver', code: 'guard-failed', target: 'M', by: 'user' });
    expect(s.log.records.at(-1)!.id).toBe(mine.commit!.id);
    expect(await rowsOf(s, here, ['id', 'm'])).toEqual(rows);
  });

  it('is refused where its id now names another kind of analysis, one with no table of its own; the rest of the path is adopted', async () => {
    const { s } = await withSide(['M', { def: times(2, 'legs'), table: 'legs', cause: by('user') }], ['M', { def: { builtin: 'groupBy', by: 'region', measure: 'minutes' }, table: 'legs', cause: by('user') }]);
    const adopted = await s.adoptPath('side', { as: 'user' });
    expect(adopted).toMatchObject({ ok: true, applied: 1, skipped: 1, steps: [{ applied: false, skippedReason: expect.stringContaining('declared again since, for no table of its own; this step ran it for table "legs"') as unknown as string }, { applied: true }] });
    expect(s.log.records.at(-1)).toMatchObject({ viewId: 'analysis:M', value: { table: 'legs', def: { builtin: 'groupBy' } } });
  });

  it('leaves an assistant its own analysis: what it corrected on a path that a person adopts, it may correct again', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), table: 'legs', cause: by('agent') }], ['M', { def: times(3, 'legs'), table: 'legs', cause: by('agent') }]);
    expect(await s.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    const again = buildDashboard(DEF).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true });
    for (const session of [s, again]) {
      expect(await rowsOf(session, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 15 }, { id: 'y', m: 21 }]);
      expect(session.analysisDeclaredBy('M')).toEqual({ by: 'act', commitId: steps[1], actor: 'agent' });
      expect((await session.declareAnalysis('M', { def: times(4, 'legs'), table: 'legs', cause: by('agent') })).materialized).toEqual(['m']);
      expect(await rowsOf(session, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 20 }, { id: 'y', m: 28 }]);
    }
  });

  it('is not carried where its table is not: a table cut on the other path is not on this one', async () => {
    const { s, steps } = await withSide(['cut', { cause: by('user') }], ['mine', { def: { ...DOUBLE, expression: 'total * 2' }, table: 'by_region', cause: by('user') }]);
    const brought = await s.bringOver(steps[1]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('"by_region"') as unknown as string } });
  });
});
