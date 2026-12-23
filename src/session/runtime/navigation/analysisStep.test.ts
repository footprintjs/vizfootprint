/**
 * AN ANALYSIS STEP CARRIED TO ANOTHER PATH ANSWERS ABOUT THE SAME ROWS.
 *
 * `bringOver` and `adoptPath` run the analysis again on the receiving path. The
 * table it reads is the one the step read (`../../../branches/plans.ts`), and the
 * record it runs is the one the step ran (`../analysis/declaration.ts` ·
 * `recordOfStep`). Both are on the step's commit. It used to read the session's
 * default table and to run whatever was declared last under the id: the answer
 * said the step was applied, and its numbers were of other rows, or of another
 * record.
 */
import { describe, expect, it } from 'vitest';
import type { DataRow } from '../../../analysis/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import type { DeclareAnalysisOptions } from '../../index.js';
import type { AnalysisAct } from '../../namespaces.js';

const DEF: DashboardDef = {
  data: {
    stops: { rows: [{ id: 'a', region: 'north', minutes: 120 }, { id: 'b', region: 'south', minutes: 30 }] as unknown as DataRow[], key: 'id' },
    legs: { rows: [{ id: 'a', region: 'west', minutes: 5 }, { id: 'y', region: 'west', minutes: 7 }] as unknown as DataRow[], key: 'id' },
  },
  actors: { sheet: { actor: 'user', label: 'The sheet' } },
  analyses: { cut: { builtin: 'aggregate', name: 'by_region', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } },
  defaultTable: 'stops',
};
const DOUBLE = { builtin: 'formula', expression: 'minutes * 2', name: 'double' } as const;
const times = (n: number, table: string, name: string) => ({ builtin: 'formula', expression: `minutes * ${n}`, name, table }) as const;

const by = (requestedBy: Actor): Cause => ({ requestedBy, computedBy: requestedBy });
type Session = ReturnType<ReturnType<typeof buildDashboard>['createSession']>;

/** A session on `main`, beside a path `side` that made these runs and nothing else; and their commits. */
async function withSide(...runs: readonly (readonly [string, DeclareAnalysisOptions])[]): Promise<{ s: Session; steps: string[] }> {
  const s = buildDashboard(DEF).createSession();
  const start = (await s.dispatch({ verb: 'annotate', target: '', note: 'start', cause: by('user') })) as { commit: { id: string } };
  await s.dispatch({ verb: 'annotate', target: '', note: 'on main', cause: by('user') });
  expect(s.newPathAt(start.commit.id, 'side').ok).toBe(true);
  const steps: string[] = [];
  for (const [id, opts] of runs) steps.push((await s.declareAnalysis(id, opts)).commit!.id);
  expect(s.switchPath('main').ok).toBe(true);
  return { s, steps };
}
const rowsOf = async (s: Session, table: string, columns?: readonly string[]): Promise<unknown> => {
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

  it('runs the record the step ran, not the last one declared under its id', async () => {
    const { s } = await withSide(['M', { def: times(2, 'stops', 'x2'), cause: by('user') }], ['M', { def: times(3, 'stops', 'x3'), cause: by('user') }]);
    expect(await s.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    expect(await rowsOf(s, 'stops', ['id', 'x2', 'x3'])).toEqual([{ id: 'a', x2: 240, x3: 360 }, { id: 'b', x2: 60, x3: 90 }]);
  });

  // one id for a column of each table, one on either path: the carried step makes its own column, and leaves the other as it was
  it.each([
    { carried: 'legs', here: 'stops' },
    { carried: 'stops', here: 'legs' },
  ])('makes the column on $carried where the last record under its id is for $here', async ({ carried, here }) => {
    const { s, steps } = await withSide(['M', { def: times(2, carried, 'm'), table: carried, cause: by('user') }]);
    await s.declareAnalysis('M', { def: times(2, here, 'm'), table: here, cause: by('user') });
    const both = { stops: [{ id: 'a', m: 240 }, { id: 'b', m: 60 }], legs: [{ id: 'a', m: 10 }, { id: 'y', m: 14 }] };
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { table: carried, def: { table: carried } } } });
    expect({ stops: await rowsOf(s, 'stops', ['id', 'm']), legs: await rowsOf(s, 'legs', ['id', 'm']) }).toEqual(both);
    // …and the log says it too: a replay is the session it was
    const again = buildDashboard(DEF).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true });
    expect({ stops: await rowsOf(again, 'stops', ['id', 'm']), legs: await rowsOf(again, 'legs', ['id', 'm']) }).toEqual(both);
  });

  it('leaves the declaration its declarer’s where the record of the step is in force: a person carries an agent’s step, and adopts nothing', async () => {
    const { s, steps } = await withSide(['mine', { def: DOUBLE, table: 'legs', cause: by('agent') }]);
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    if (!brought.ok) throw new Error(brought.gap.detail);
    const { def, ...act } = brought.commit!.value as AnalysisAct;
    expect(act).toEqual({ id: 'mine', table: 'legs' });
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', commitId: steps[0], actor: 'agent' });
    // …while a person who declares that very record again adopts it, also with a cause that names the step
    const again = await s.declareAnalysis('mine', { def: def!, table: 'legs', cause: { ...by('user'), replayedFrom: steps[0]! } });
    expect(again.commit!.value).toMatchObject({ adopts: true });
    expect(s.analysisDeclaredBy('mine')).toEqual({ by: 'act', commitId: again.commit!.id, actor: 'user' });
  });

  it('is not carried by an agent where a person has declared another record under its id: the step says why, and that record stays in force', async () => {
    const { s } = await withSide(['M', { def: times(2, 'stops', 'x2'), cause: by('agent') }]);
    const mine = await s.declareAnalysis('M', { def: times(3, 'stops', 'x3'), cause: by('user') });
    const adopted = await s.adoptPath('side', { as: 'agent' });
    expect(adopted).toMatchObject({ ok: true, applied: 0, skipped: 1, steps: [{ applied: false, skippedReason: expect.stringContaining('"M"') as unknown as string }] });
    expect(s.log.records.at(-1)!.id).toBe(mine.commit!.id);
    expect((await s.declareAnalysis('M', { cause: by('user') })).materialized).toEqual(['x3']);
  });

  it('leaves the record in force as it was where the step is refused', async () => {
    const { s, steps } = await withSide(['cut', { cause: by('user') }], ['M', { def: { ...DOUBLE, expression: 'total * 2' }, table: 'by_region', cause: by('user') }]);
    const mine = await s.declareAnalysis('M', { def: times(3, 'stops', 'x3'), cause: by('user') });
    expect(await s.bringOver(steps[1]!, { as: 'user' })).toMatchObject({ ok: false });
    expect(s.analysisDeclaredBy('M')).toMatchObject({ by: 'act', commitId: mine.commit!.id });
    expect((await s.declareAnalysis('M', { cause: by('user') })).materialized).toEqual(['x3']);
  });

  it('puts the record of the step in force where it lands, and the replay says the same', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops', 'x2'), cause: by('user') }]);
    await s.declareAnalysis('M', { def: times(3, 'stops', 'x3'), cause: by('user') });
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    if (!brought.ok) throw new Error(brought.gap.detail);
    const again = buildDashboard(DEF).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true });
    for (const session of [s, again]) {
      expect(session.analysisDeclaredBy('M')).toEqual({ by: 'act', commitId: brought.commit!.id, actor: 'user' });
      expect((await session.declareAnalysis('M', { cause: by('user') })).materialized).toEqual(['x2']);
    }
  });

  it('is not carried where its table is not: a table cut on the other path is not on this one', async () => {
    const { s, steps } = await withSide(['cut', { cause: by('user') }], ['mine', { def: { ...DOUBLE, expression: 'total * 2' }, table: 'by_region', cause: by('user') }]);
    const brought = await s.bringOver(steps[1]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('"by_region"') as unknown as string } });
  });
});
