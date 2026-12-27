/**
 * A DASHBOARD HAS THE CALCULATIONS THAT ITS PAGE BRINGS, AND NO OTHERS. What each door says of a record whose calculation
 * was not brought, and what becomes of a saved session that has one.
 */
import { describe, expect, it } from 'vitest';
import { vizAsTools } from '../agent/index.js';
import { buildDashboard, buildDashboardAsync, defFeatures, openSession, type DashboardDef } from '../def/index.js';
import { openOrderedHistory, restoreOrderedHistory, type InteractionSession } from '../session/index.js';
import { allCalculations, correlation, defineAnalysis, formula, formulaAnalysis, type Calculation } from './index.js';

const DEF: DashboardDef = {
  data: { sales: { rows: [{ id: 'a', price: 2, units: 3 }, { id: 'b', price: 4, units: 1 }, { id: 'c', price: 1, units: 5 }], key: 'id' } },
  defaultTable: 'sales', actors: { bars: { actor: 'user' } },
};
const EARNED = { builtin: 'formula', table: 'sales', name: 'earned', expression: 'price * units' } as const;
const TOGETHER = { builtin: 'correlation', x: 'price', y: 'units' } as const;
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const words = (name: string, has = ''): string => `the page did not bring the "${name}" calculation${has === '' ? '' : `, only ${has}`} — import { ${name} }`;
const open = (analyses: readonly Calculation[] = []): InteractionSession => buildDashboard(DEF, { analyses }).createSession();
const earned = async (session: InteractionSession): Promise<unknown> => {
  const read = await session.viewQuery({ table: 'sales', columns: ['earned'] });
  return read.ok ? read.rows.map((row) => row['earned']) : read.rejected;
};

describe('a definition that names a calculation which the page did not bring', () => {
  const def: DashboardDef = { ...DEF, analyses: { earned: EARNED, together: TOGETHER } };

  it('is refused by every door that builds one, with a sentence for each', async () => {
    const both = [`analyses["earned"]: ${words('formula')}`, `analyses["together"]: ${words('correlation')}`];
    const said = openSession(def);
    expect(said.ok ? [] : said.refusals).toEqual(both.map((one) => expect.stringContaining(one) as unknown));
    for (const one of both) expect(() => buildDashboard(def)).toThrow(one);
    await expect(buildDashboardAsync(def, { analyses: [formula] })).rejects.toThrow(`analyses["together"]: ${words('correlation', 'formula')}`);
  });

  it('opens once they are brought, and has no more than those', async () => {
    const dashboard = buildDashboard(def, { analyses: [formula, correlation] });
    expect(defFeatures(dashboard).analyses).toEqual([{ id: 'earned', kind: 'transform', builtin: 'formula' }, { id: 'together', kind: 'test', builtin: 'correlation' }]);
    expect((await dashboard.createSession().declareAnalysis('earned', { cause })).materialized).toEqual(['earned']);
  });

  it('needs none of them for code of the page', async () => {
    const session = buildDashboard({ ...DEF, analyses: { earned: formulaAnalysis({ expression: 'price * units', name: 'earned', table: 'sales' }) } }).createSession();
    await session.declareAnalysis('earned', { cause });
    expect(await earned(session)).toEqual([6, 4, 5]);
  });
});

describe('an act that brings a record', () => {
  it('is refused where the calculation is not here: nothing lands, nothing is registered, and the gap says what is missing', async () => {
    const session = open([correlation]);
    await expect(session.declareAnalysis('earned', { def: EARNED, cause })).rejects.toThrow(words('formula', 'correlation'));
    expect(() => session.registerAnalysis('earned', EARNED)).toThrow(words('formula', 'correlation'));
    const act = await session.dispatch({ verb: 'analyze', analysisId: 'earned', def: EARNED, cause });
    expect(act).toMatchObject({ ok: false, rejection: { code: 'needs-analysis-kind', detail: expect.stringContaining(words('formula', 'correlation')) as unknown } });
    expect(session.gaps()).toMatchObject([{ code: 'needs-analysis-kind', op: 'analyze', target: 'earned' }]);
    const answer = await vizAsTools(session).call('viz.declare_analysis', { analysisId: 'earned', def: EARNED });
    expect(JSON.stringify(answer)).toContain('the page did not bring');
    expect([session.log.records, session.analysisIds()]).toEqual([[], []]);
  });
});

describe('a saved session with a step whose calculation is not here', () => {
  async function saved(): Promise<InteractionSession> {
    const session = open(allCalculations);
    await session.declareAnalysis('earned', { def: EARNED, cause });
    await session.declareAnalysis('together', { def: { ...TOGETHER, y: 'earned' }, cause });
    await session.dispatch({ verb: 'select', viewId: 'bars', field: 'id', value: 'a', cause });
    return session;
  }

  it('opens with every step, says which column is missing and why, and does not run it', async () => {
    const before = await saved();
    const session = open([correlation]);
    expect(await session.replay(before.log.records)).toMatchObject({ ok: true, filed: 1 });
    expect(session.log.records.map(({ id }) => id)).toEqual(before.log.records.map(({ id }) => id));
    expect(session.gaps()).toMatchObject([{ code: 'needs-analysis-kind', op: 'replay', target: 'earned', detail: expect.stringContaining(`ran analysis "earned", and ${words('formula', 'correlation')}`) as unknown }]);
    expect(await earned(session)).toContain('earned');
    const listed = (await session.overview()).analyses;
    expect(listed).toMatchObject([{ id: 'earned', kind: 'transform', produces: 'columns', ready: false, blockedBy: 'needs-analysis-kind' }, { id: 'together', kind: 'test', produces: 'scalar', ready: false, blockedBy: 'needs-column' }]);
  });

  it('answers a run of that step by its name with the same words, and lands nothing', async () => {
    const session = open();
    await session.replay((await saved()).log.records);
    const count = session.log.records.length;
    expect(await session.declareAnalysis('earned', { cause })).toMatchObject({ result: { ok: false }, gap: { code: 'needs-analysis-kind', detail: expect.stringContaining(words('formula')) as unknown } });
    expect(session.log.records).toHaveLength(count);
  });

  it('carries that step to no other path, in the same words', async () => {
    const before = open(allCalculations);
    await before.dispatch({ verb: 'annotate', target: '', note: 'start', cause });
    const start = before.log.records[0]!.id;
    const step = (await before.declareAnalysis('earned', { def: EARNED, cause })).commit!.id;
    const session = open();
    await session.replay(before.log.records);
    session.newPathAt(start, 'side');
    expect(await session.bringOver(step, { as: 'user' })).toMatchObject({ ok: false, gap: { code: 'needs-analysis-kind', detail: expect.stringContaining(words('formula')) as unknown } });
  });

  it('is whole again on a page that brings it', async () => {
    const session = open([formula, correlation]);
    expect(await session.replay((await saved()).log.records)).toMatchObject({ ok: true, filed: 0 });
    expect(await earned(session)).toEqual([6]); // the row that was picked
  });

  it('is not opened as an ordered history, which is whole or not at all', async () => {
    const identity = { stream: 'sales', generation: 'one', dataRevision: 'v1' };
    const before = open(allCalculations);
    const history = openOrderedHistory(before, identity);
    await before.declareAnalysis('earned', { def: EARNED, cause });
    const { body, sha256 } = await history.checkpoint();
    await expect(restoreOrderedHistory(() => open([correlation]), identity, body, sha256)).rejects.toThrow();
    const { session } = await restoreOrderedHistory(() => open([formula]), identity, body, sha256);
    expect(await earned(session)).toEqual([6, 4, 5]);
  });
});

it('a definition of an analysis is made into a module first, and then runs without a calculation of the library', async () => {
  const session = open();
  const def = formulaAnalysis({ expression: 'price * units', name: 'earned', table: 'sales' }).def;
  await expect(session.declareAnalysis('earned', { def: def as never, cause })).rejects.toThrow('defineAnalysis from "vizfootprint/calculations"');
  expect((await session.declareAnalysis('earned', { def: defineAnalysis(def), cause })).materialized).toEqual(['earned']);
});
