/**
 * A STEP THAT RAN CODE IS PERFORMED AGAIN WITH THIS SESSION'S OWN CODE.
 *
 * A commit cannot carry code, so such a step names its analysis and no more
 * (`../../README.md`). What the session itself declares under that id is taken for
 * what ran, and never a record that another commit of the log declares under it: the
 * replay used to run that one, and answered with its numbers and no gap.
 */
import { describe, expect, it } from 'vitest';
import { correlationAnalysis, formulaAnalysis, groupByAnalysis, type DataRow } from '../../../analysis/index.js';
import type { Cause } from '../../../cause/index.js';
import { buildDashboard, type AnalysisSlot, type DashboardDef } from '../../../def/index.js';
import { aggregateAnalysis } from '../../../derive/index.js';
import { openOrderedHistory, restoreOrderedHistory, type InteractionSession } from '../../index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
const ROWS = [1, 2, 3, 4].map((m) => ({ id: `r${m}`, line: m % 2 ? 'x' : 'y', m, k: 5 - m * m })) as unknown as DataRow[];
const IDENTITY = { stream: 'steps', generation: 'one', dataRevision: 'rows' };
const defOver = (table: string, coded = true): DashboardDef => ({
  data: { rides: { rows: ROWS, key: 'id' } },
  defaultTable: 'rides',
  actors: { sheet: { actor: 'user' } },
  ...(coded ? { analyses: { K: formulaAnalysis({ expression: 'm * 100', name: 'z', table }) } } : {}),
});
const CUT = { builtin: 'aggregate', name: 'cut', ops: 1, groupBy: ['line'], measures: [{ as: 'm', expr: { op: 'sum', args: [{ col: 'm' }] } }] } as const;
const record = (name: string, table: string) => ({ builtin: 'formula', expression: 'm * 7', name, table }) as const;
const z = async (s: InteractionSession, table: string, column = 'z'): Promise<unknown> => {
  const rows = await s.viewQuery({ table, columns: [column], limit: 9 });
  return rows.ok ? rows.rows.map((row) => row[column]) : 'nothing';
};
/** The log of a session where `K` ran as code over `table`, and an act declared a record under its id afterwards. */
async function wroteOver(table: string, later: string): Promise<{ s: InteractionSession; step: string }> {
  const s = buildDashboard(defOver(table)).createSession();
  if (table === 'cut') await s.declareAnalysis('C', { def: CUT, cause });
  const step = (await s.declareAnalysis('K', { table, cause })).commit!.id;
  expect((await s.declareAnalysis('K', { def: record(later, table), table, cause })).materialized).toEqual([later]);
  return { s, step };
}

describe('a step that ran code, in a log that declares a record under its id later', () => {
  it.each([
    ['cut', 'z', [400, 600], [28, 42]],
    ['cut', 'q', [400, 600], [400, 600]],
    ['rides', 'z', [100, 200, 300, 400], [7, 14, 21, 28]],
  ] as const)('comes back as it was: over %s, where the record lands %s', async (table, later, there, atTheEnd) => {
    const { s, step } = await wroteOver(table, later);
    const again = buildDashboard(defOver(table)).createSession();
    expect(await again.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, filed: 0 });
    for (const session of [s, again]) {
      expect(await z(session, table)).toEqual(atTheEnd);
      session.seek(step);
      expect(await z(session, table)).toEqual(there);
    }
  });

  it('is a gap where this session does not declare that code, and is not carried to another path as something else', async () => {
    const { s, step } = await wroteOver('rides', 'q');
    const history = openOrderedHistory(buildDashboard(defOver('rides', false)).createSession(), IDENTITY);
    const bare = history.session;
    expect(await bare.replay(s.log.records)).toMatchObject({ ok: true, reran: 1, filed: 1 });
    expect(bare.gaps().at(-1)).toMatchObject({ code: 'needs-analysis-kind', op: 'replay', detail: `commit ${step} ran analysis "K", which this session does not declare — any column it wrote could not be rebuilt; declare it and replay again` });
    expect([await z(bare, 'rides', 'q'), await z(bare, 'rides')]).toEqual([[7, 14, 21, 28], 'nothing']);
    // the record under its id is not what it ran, and neither is what the host registers from now on
    for (const register of [() => undefined, () => bare.registerAnalysis('K', formulaAnalysis({ expression: 'm * 9', name: 'z', table: 'rides' }))]) {
      register();
      const [before, acts] = [bare.log.records.length, history.length];
      expect(await bare.bringOver(step, { as: 'user' })).toMatchObject({
        ok: false,
        gap: { code: 'needs-analysis-kind', op: 'bringOver', target: 'K', detail: `commit ${step} does not say what it ran under analysis "K", as a commit cannot carry code, and this session declared nothing there when it replayed the log — declare it and replay again` },
      });
      // no step, and one act on the trail: the refusal
      expect([bare.log.records.length, history.length]).toEqual([before, acts + 1]);
      expect(history.at(acts)).toMatchObject({ kind: 'refused', op: 'bringOver', code: 'needs-analysis-kind', target: 'K', by: 'user' });
    }
  });

  // the log does not say whether code left a column behind, and a saved history opens whole or not at all
  it.each<[string, AnalysisSlot, unknown, number]>([
    ['a column', formulaAnalysis({ expression: 'm * 100', name: 'z', table: 'rides' }), [100, 200, 300, 400], 0],
    ['a statistic', correlationAnalysis({ id: 'K', x: 'm', y: 'k' }), 'nothing', 1],
    ['a summary', groupByAnalysis({ id: 'K', by: 'line', measure: 'm' }), 'nothing', 0],
  ])('keeps a saved history closed until the fresh session declares that code, and then it opens as it was: %s', async (_, code, left, tests) => {
    const fresh = () => buildDashboard(defOver('rides', false)).createSession();
    const saved = openOrderedHistory(fresh(), IDENTITY);
    const step = (await saved.session.declareAnalysis('K', { def: code, cause })).commit!.id;
    await saved.session.declareAnalysis('K', { def: record('q', 'rides'), cause });
    const { body, sha256 } = await saved.checkpoint();
    await expect(restoreOrderedHistory(fresh, IDENTITY, body, sha256)).rejects.toThrow(`native replay could not restore this checkpoint: commit ${step} ran analysis "K", which this session does not declare — any column it wrote could not be rebuilt; declare it and replay again`);
    const again = await restoreOrderedHistory(() => {
      const session = fresh();
      session.registerAnalysis('K', code);
      return session;
    }, IDENTITY, body, sha256);
    for (const session of [saved.session, again.session]) {
      expect([session.gaps(), session.ledger().length]).toEqual([[], tests]);
      expect(await z(session, 'rides', 'q')).toEqual([7, 14, 21, 28]);
      session.seek(step);
      expect([await z(session, 'rides'), await z(session, 'rides', 'q')]).toEqual([left, 'nothing']);
    }
  });

  // a known limit: the commit names the analysis and no more, so nothing here can tell that this is not the code that ran
  it.each<[string, AnalysisSlot]>([
    ['other code', formulaAnalysis({ expression: 'm * 9', name: 'z', table: 'rides' })],
    ['a record', { builtin: 'formula', expression: 'm * 9', name: 'z', table: 'rides' }],
  ])('is performed with whatever this session has under the id, and no gap says that it is something else: %s', async (_, other) => {
    const { s, step } = await wroteOver('rides', 'q');
    const again = buildDashboard(defOver('rides', false)).createSession();
    again.registerAnalysis('K', other);
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
    again.seek(step);
    expect(await z(again, 'rides')).toEqual([9, 18, 27, 36]);
  });

  // which code a refusal has is a question about the analysis that ran (`gapCodeFor`)
  it('is reported in the terms of what it ran where its values cannot land any more, and not of what is in force under its id', async () => {
    const summed = (name: string) => aggregateAnalysis({ name: 'made', table: 'rides', ops: 1, groupBy: [name === 'm' ? 'line' : 'id'], measures: [{ as: name, expr: { op: 'sum', args: [{ col: 'm' }] } }] });
    const filled = (name: string): DashboardDef => ({ ...defOver('rides', false), data: { rides: { rows: ROWS, key: 'id' }, made: { columns: { line: {}, m: {} }, filledBy: 'K' } }, analyses: { K: summed(name) } });
    const named: DashboardDef = { ...defOver('rides', false), data: { rides: { rows: ROWS.map((row) => ({ ...row, z: 0 })) as unknown as DataRow[], key: 'id' } } };
    const derived = { def: { builtin: 'derive', name: 'z', table: 'rides', column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: 'm' }, { lit: 1 }] } } } } as const;
    for (const [here, there, ran, target] of [[defOver('rides', false), named, derived, 'z'], [filled('m'), filled('n'), {}, 'made']] as const) {
      const s = buildDashboard(here).createSession();
      expect((await s.declareAnalysis('K', { ...ran, cause })).gap).toBeUndefined();
      await s.declareAnalysis('K', { def: record('q', 'rides'), cause });
      const again = buildDashboard(there).createSession();
      expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 1 });
      expect(again.gaps()).toMatchObject([{ code: 'derive-invalid', op: 'replay', target }]);
    }
  });

  it('is carried by an agent over an agent’s declaration, as an older log may hold one, and its commit says no more than the step’s', async () => {
    const { s, step } = await wroteOver('rides', 'q');
    const later = s.log.records.at(-1)!.id;
    const again = buildDashboard(defOver('rides')).createSession();
    expect(await again.replay(s.log.records.map((one) => (one.id === later ? { ...one, cause: { ...one.cause, requestedBy: 'agent' as const } } : one)))).toMatchObject({ ok: true, filed: 0 });
    const brought = await again.bringOver(step, { as: 'agent' });
    expect(brought).toMatchObject({ ok: true });
    expect((brought as { commit: { value: unknown } }).commit.value).toEqual({ id: 'K', table: 'rides' });
    expect(await z(again, 'rides')).toEqual([100, 200, 300, 400]);
    expect(again.analysisDeclaredBy('K')).toEqual({ by: 'act', commitId: later, actor: 'agent' });
  });
});
