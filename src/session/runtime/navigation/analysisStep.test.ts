/**
 * AN ANALYSIS STEP CARRIED TO ANOTHER PATH ANSWERS ABOUT THE SAME ROWS.
 *
 * `bringOver` and `adoptPath` run the analysis again on the receiving path. The
 * table it reads is the one the step read, as its commit says
 * (`../../../branches/plans.ts`). It used to be the session's default table,
 * whatever the step had read: the answer said the step was applied, and its
 * numbers were of other rows.
 */
import { describe, expect, it } from 'vitest';
import type { DataRow } from '../../../analysis/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import type { DeclareAnalysisOptions } from '../../index.js';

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

  it('is not carried where its table is not: a table cut on the other path is not on this one', async () => {
    const { s, steps } = await withSide(['cut', { cause: by('user') }], ['mine', { def: { ...DOUBLE, expression: 'total * 2' }, table: 'by_region', cause: by('user') }]);
    const brought = await s.bringOver(steps[1]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('"by_region"') as unknown as string } });
  });
});
