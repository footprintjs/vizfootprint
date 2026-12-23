/**
 * A STEP THAT RAN CODE IS PERFORMED AGAIN WITH THIS SESSION'S OWN CODE.
 *
 * A commit cannot carry code, so such a step names its analysis and no more
 * (`../../README.md`). What the session itself declares under that id is taken for
 * what ran, and never a record that another commit of the log declares under it: the
 * replay used to run that one, and answered with its numbers and no gap.
 */
import { describe, expect, it } from 'vitest';
import { formulaAnalysis, type DataRow } from '../../../analysis/index.js';
import type { Cause } from '../../../cause/index.js';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import { openOrderedHistory, type InteractionSession } from '../../index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
const defOver = (table: string, coded = true): DashboardDef => ({
  data: { rides: { rows: [1, 2, 3, 4].map((m) => ({ id: `r${m}`, line: m % 2 ? 'x' : 'y', m })) as unknown as DataRow[], key: 'id' } },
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
    const history = openOrderedHistory(buildDashboard(defOver('rides', false)).createSession(), { stream: 'steps', generation: 'one', dataRevision: 'rows' });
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
