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
 * that is a later record whose columns are for another table than the one the step
 * read, the step is refused (`../analysis/declaration.ts` · `declaredForAnotherTable`).
 */
import { describe, expect, it } from 'vitest';
import { formulaAnalysis, type DataRow } from '../../../analysis/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import type { AnalysisAct } from '../../namespaces.js';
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
    coded: formulaAnalysis({ expression: 'minutes * 2', name: 'm', table: 'legs' }),
  },
  defaultTable: 'stops',
};
/** The same rows in a table `data`, which is the table of a record that names none. */
const WITH_DATA: DashboardDef = { data: { data: DEF.data!['stops']!, legs: DEF.data!['legs']! }, actors: DEF.actors };
const MEANS = { builtin: 'groupBy', by: 'region', measure: 'minutes' } as const;
const DOUBLE = { builtin: 'formula', expression: 'minutes * 2', name: 'double' } as const;
const times = (n: number, table?: string) => ({ builtin: 'formula', expression: `minutes * ${n}`, name: 'm', ...(table === undefined ? {} : { table }) }) as const;

const by = (requestedBy: Actor): Cause => ({ requestedBy, computedBy: requestedBy });

type Run = readonly [string, DeclareAnalysisOptions];

/** A session on `main`, beside a path `side` that made these runs and nothing else; their commits; and the session's history. */
const withSide = (...runs: readonly Run[]) => withSideOf(DEF, ...runs);
async function withSideOf(def: DashboardDef, ...runs: readonly Run[]): Promise<{ s: InteractionSession; steps: string[]; history: OrderedHistory }> {
  const history = openOrderedHistory(buildDashboard(def).createSession(), { stream: 'steps', generation: 'one', dataRevision: 'rows' });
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

  it('says of an old step whose record names no table what a run of it would say, and not that its id was declared again', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    // as 11.4.0 wrote it: the record of the commit, without the table that this version gives it
    const { def, ...act } = s.log.records.find((record) => record.id === steps[0])!.value as AnalysisAct;
    const { table: _, ...unnamed } = def as { table: string };
    const old = buildDashboard(DEF).createSession();
    expect(await old.replay(s.log.records.map((record) => (record.id === steps[0] ? { ...record, value: { ...act, def: unnamed } } : record)))).toMatchObject({ ok: true });
    expect(await old.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('names no table, so its columns are for "data"; this act read "stops": name that table in the record') as unknown as string } });
  });

  const refusal = (its: string, read: string) =>
    `analysis "M" was declared again since, for table "${its}", and this step read table "${read}": run now, it would put values made of the rows of "${read}" beside the rows of "${its}" — declare what the step ran again on this path, under another id to keep both`;

  // one id for a column of each table, one on either path
  it.each([
    { read: 'legs', its: 'stops' },
    { read: 'stops', its: 'legs' },
  ])('is refused over $read where the columns of its id are for $its by now: the reason names both, and no row changes', async ({ read, its }) => {
    const { s, steps, history } = await withSide(['M', { def: times(2, read), table: read, cause: by('user') }]);
    const mine = await s.declareAnalysis('M', { def: times(2, its), table: its, cause: by('user') });
    const [rows, acts] = [await rowsOf(s, its, ['id', 'm']), history.length];
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'bringOver', target: 'M', detail: refusal(its, read) } });
    // one act on the trail, the refusal; no step, and no row that changed
    expect(history.length).toBe(acts + 1);
    expect(history.at(acts)).toMatchObject({ kind: 'refused', op: 'bringOver', code: 'guard-failed', target: 'M', by: 'user' });
    expect(s.log.records.at(-1)!.id).toBe(mine.commit!.id);
    expect(await rowsOf(s, its, ['id', 'm'])).toEqual(rows);
  });

  // whatever the step was, and whatever table its own record named: what counts is the table it READ
  it.each<[string, DashboardDef, string, DeclareAnalysisOptions, DeclareAnalysisOptions]>([
    ['a statistic, and neither record names a table', WITH_DATA, 'data', { def: MEANS, table: 'legs' }, { def: times(2) }],
    ['another column of that very table, made from the rows of a second one', DEF, 'stops', { def: { ...times(5, 'stops'), name: 'other' }, table: 'legs' }, { def: times(2, 'stops') }],
  ])('leaves right values alone where the step was %s; the rest of its path is adopted', async (_, def, its, step, later) => {
    const { s } = await withSideOf(def, ['M', { ...step, cause: by('user') }], ['N', { def: MEANS, cause: by('user') }]);
    await s.declareAnalysis('M', { ...later, cause: by('user') });
    expect(await s.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 1, skipped: 1, steps: [{ applied: false, skippedReason: refusal(its, 'legs') }, { applied: true }] });
    expect(await rowsOf(s, its, ['id', 'm'])).toEqual([{ id: 'a', m: 240 }, { id: 'b', m: 60 }]);
  });

  it('is refused also where the step ran an analysis written in code', async () => {
    const { s, steps } = await withSide(['coded', { table: 'legs', cause: by('user') }]);
    await s.declareAnalysis('coded', { def: times(2, 'stops'), table: 'stops', cause: by('user') });
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: false, gap: { detail: refusal('stops', 'legs').replace('"M"', '"coded"') } });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual([{ id: 'a', m: 240 }, { id: 'b', m: 60 }]);
  });

  // …and it is carried wherever the later record lands nothing beside other rows
  it.each([
    { first: undefined, then: 'data' },
    { first: 'data', then: undefined },
  ])('is carried where its record named the table $first and the later one $then: both are for the table `data`', async ({ first, then }) => {
    const { s } = await withSideOf(WITH_DATA, ['M', { def: times(2, first), cause: by('agent') }], ['M', { def: times(3, then), cause: by('agent') }]);
    expect(await s.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    expect(await rowsOf(s, 'data', ['id', 'm'])).toEqual([{ id: 'a', m: 360 }, { id: 'b', m: 90 }]);
  });

  it('is carried where the later record is for the table the step read, or lands no column at all', async () => {
    const { s, steps } = await withSide(['M', { def: MEANS, table: 'legs', cause: by('user') }], ['M', { def: times(2, 'legs'), table: 'legs', cause: by('user') }]);
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { table: 'legs', def: { builtin: 'formula' } } } });
    expect(await rowsOf(s, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 10 }, { id: 'y', m: 14 }]);
    await s.declareAnalysis('M', { def: MEANS, cause: by('user') });
    expect(await s.bringOver(steps[1]!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { table: 'legs', def: { builtin: 'groupBy' } } } });
  });

  it('is carried with the record it ran, also where that makes a column for one table from the rows of another', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), cause: by('user') }]);
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { table: 'stops', landsOn: 'legs' } } });
    expect(await rowsOf(s, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 240 }, { id: 'y', m: null }]);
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
