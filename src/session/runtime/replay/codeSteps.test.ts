/**
 * A STEP THAT RAN CODE IS PERFORMED AGAIN WITH THIS SESSION'S OWN CODE.
 *
 * A commit cannot carry code, so such a step names its analysis and no more
 * (`../../README.md`). What the session itself declares under that id is taken for
 * what ran, and never a record that another commit of the log declares under it: the
 * replay used to run that one, and answered with its numbers and no gap.
 */
import { describe, expect, it } from 'vitest';
import { allCalculations, correlationAnalysis, defineAnalysis, formulaAnalysis, groupByAnalysis, type DataRow } from '../../../calculations/index.js';
import type { Cause } from '../../../cause/index.js';
import { reject, type DataProvider } from '../../../data/index.js';
import { buildDashboard, type AnalysisSlot, type DashboardDef } from '../../../def/index.js';
import { aggregateAnalysis } from '../../../calculations/derived/index.js';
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
  const s = buildDashboard(defOver(table), { analyses: allCalculations }).createSession();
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
    const again = buildDashboard(defOver(table), { analyses: allCalculations }).createSession();
    expect(await again.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, filed: 0 });
    for (const session of [s, again]) {
      expect(await z(session, table)).toEqual(atTheEnd);
      session.seek(step);
      expect(await z(session, table)).toEqual(there);
    }
  });

  it('is the same step beside one made now, where an earlier version wrote its commit and did not say which columns it landed', async () => {
    const s = buildDashboard(defOver('rides'), { analyses: allCalculations }).createSession();
    const first = (await s.declareAnalysis('C', { def: CUT, cause })).commit!.id;
    const step = (await s.declareAnalysis('K', { table: 'rides', cause })).commit!;
    expect(step.value).toEqual({ id: 'K', table: 'rides', lands: ['z'] });
    const old = s.log.records.map((one) => (one.id === step.id ? { ...one, value: { id: 'K', table: 'rides' } } : one));

    const again = buildDashboard(defOver('rides'), { analyses: allCalculations }).createSession();
    expect(await again.replay(JSON.stringify(old))).toMatchObject({ ok: true, filed: 0 });
    again.seek(first);
    const now = (await again.declareAnalysis('K', { table: 'rides', cause })).commit!.id;
    expect(await again.compare(step.id, now)).toMatchObject({ ok: true, changed: [], onlyA: [], onlyB: [] });
  });

  it('is a gap where this session does not declare that code, and is not carried to another path as something else', async () => {
    const { s, step } = await wroteOver('rides', 'q');
    const history = openOrderedHistory(buildDashboard(defOver('rides', false), { analyses: allCalculations }).createSession(), IDENTITY);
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
    const fresh = () => buildDashboard(defOver('rides', false), { analyses: allCalculations }).createSession();
    for (const recordIs of ['later', 'earlier'] as const) {
      const saved = openOrderedHistory(fresh(), IDENTITY);
      const declared = () => saved.session.declareAnalysis('K', { def: record('q', 'rides'), cause });
      if (recordIs === 'earlier') await declared();
      const step = (await saved.session.declareAnalysis('K', { def: code, cause })).commit!.id;
      if (recordIs === 'later') await declared();
      const { body, sha256 } = await saved.checkpoint();
      await expect(restoreOrderedHistory(fresh, IDENTITY, body, sha256)).rejects.toThrow(`native replay could not restore this checkpoint: commit ${step} ran analysis "K", which this session does not declare — any column it wrote could not be rebuilt; declare it and replay again`);
      // where that code is gone, the log still opens, and says which step it could not perform
      expect(await fresh().replay((JSON.parse(body) as { log: string }).log)).toMatchObject({ ok: true, filed: 1 });
      const again = await restoreOrderedHistory(() => {
        const session = fresh();
        session.registerAnalysis('K', code);
        return session;
      }, IDENTITY, body, sha256);
      for (const session of [saved.session, again.session]) {
        expect([session.gaps(), session.ledger().length]).toEqual([[], tests]);
        expect(await z(session, 'rides', 'q')).toEqual([7, 14, 21, 28]);
        session.seek(step);
        expect([await z(session, 'rides'), await z(session, 'rides', 'q')]).toEqual([left, recordIs === 'later' ? 'nothing' : [7, 14, 21, 28]]);
      }
    }
  });

  // a commit without a record ran code, so the record that stood there had been replaced by then
  it('puts an end to the record that stood under its id: this session’s own code is in force after the replay, as it was', async () => {
    const code = formulaAnalysis({ expression: 'm * 100', name: 'z', table: 'rides' });
    const s = buildDashboard(defOver('rides', false), { analyses: allCalculations }).createSession();
    await s.declareAnalysis('K', { def: record('z', 'rides'), cause });
    s.registerAnalysis('K', code);
    await s.declareAnalysis('K', { cause });
    const again = buildDashboard(defOver('rides', false), { analyses: allCalculations }).createSession();
    again.registerAnalysis('K', code);
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
    for (const session of [s, again]) {
      expect(session.analysisDeclaredBy('K')).toEqual({ by: 'host' });
      await session.declareAnalysis('K', { cause });
      expect(await z(session, 'rides')).toEqual([100, 200, 300, 400]);
    }
  });

  it('puts an end to it, too, where this session has no code there: the id stands for nothing, and never for a record that was replaced', async () => {
    const s = buildDashboard(defOver('rides', false), { analyses: allCalculations }).createSession();
    await s.declareAnalysis('K', { def: record('z', 'rides'), cause });
    await s.declareAnalysis('K', { def: formulaAnalysis({ expression: 'm * 100', name: 'z', table: 'rides' }), cause });
    const bare = buildDashboard(defOver('rides', false), { analyses: allCalculations }).createSession();
    expect(await bare.replay(s.log.records)).toMatchObject({ ok: true, filed: 1 });
    expect([bare.hasAnalysis('K'), bare.analysisDeclaredBy('K')]).toEqual([false, undefined]);
    await expect(bare.declareAnalysis('K', { cause })).rejects.toThrow('"K"');
  });

  // no commit says who brought code, so the log cannot show that the column was an agent's: it is taken at its word
  describe('opens where another analysis took over a column that an agent’s own code had written', () => {
    const code = formulaAnalysis({ expression: 'm * 100', name: 'z', table: 'rides' });
    const agent: Cause = { requestedBy: 'agent', computedBy: 'agent' };
    const taken = [{ kind: 'column', name: 'z', table: 'rides', heldBy: 'K' }];
    const fresh = () => buildDashboard(defOver('rides', false), { analyses: allCalculations }).createSession();

    it.each([['a person’s', cause], ['another of the agent’s', agent]])('%s: every step shows what it showed', async (_, by) => {
      const s = fresh();
      const step = (await s.declareAnalysis('K', { def: code, cause: agent })).commit!.id;
      const taking = (await s.declareAnalysis('other', { def: record('z', 'rides'), cause: by })).commit!;
      expect(taking.value).toMatchObject({ supersedes: taken });
      const again = fresh();
      again.registerAnalysis('K', code);
      expect(await again.replay(JSON.stringify(s.log.records))).toMatchObject({ ok: true, landed: 2, reran: 2, filed: 0 });
      expect(again.log.records.map(({ id, value }) => [id, value])).toEqual(s.log.records.map(({ id, value }) => [id, value]));
      for (const session of [s, again]) {
        expect(await z(session, 'rides')).toEqual([7, 14, 21, 28]);
        session.seek(step);
        expect(await z(session, 'rides')).toEqual([100, 200, 300, 400]);
      }
    });

    it('without that code: it opens with a gap for that step alone', async () => {
      const s = fresh();
      const step = (await s.declareAnalysis('K', { def: code, cause: agent })).commit!.id;
      await s.declareAnalysis('other', { def: record('z', 'rides'), cause });
      const again = fresh();
      expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 1 });
      expect(again.gaps().map(({ code: why, target }) => [why, target])).toEqual([['needs-analysis-kind', 'K']]);
      expect(await z(again, 'rides')).toEqual([7, 14, 21, 28]);
      again.seek(step);
      expect(await z(again, 'rides')).toBe('nothing');
    });

    it.each([
      ['a column that the code did not land', { name: 'q' }],
      ['a column of a table that it did not write to', { table: 'cities' }],
      ['a table', { kind: 'table' }],
    ])('but not where the log says that %s was taken from it: its own commit says otherwise', async (_, lie) => {
      const s = fresh();
      await s.declareAnalysis('K', { def: code, cause: agent });
      await s.declareAnalysis('other', { def: record('z', 'rides'), cause });
      const records = JSON.parse(JSON.stringify(s.log.records)) as { value: { supersedes?: object[] } }[];
      records[1]!.value.supersedes = [{ ...taken[0], ...lie }];
      const again = fresh();
      again.registerAnalysis('K', code);
      expect(await again.replay(JSON.stringify(records))).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('from analysis "K", which the log does not show holding it there') as unknown as string } });
      expect(again.log.records).toHaveLength(0);
    });

    it('on another path, where a person brought the agent’s step over and then took its column', async () => {
      const s = fresh();
      await s.dispatch({ verb: 'annotate', target: '', note: 'start', cause });
      const root = s.log.records.at(-1)!.id;
      const step = (await s.declareAnalysis('K', { def: code, cause: agent })).commit!.id;
      s.newPathAt(root, 'side');
      expect((await s.bringOver(step, { as: 'user' })).ok).toBe(true);
      expect((await s.declareAnalysis('other', { def: record('z', 'rides'), cause })).commit!.value).toMatchObject({ supersedes: taken });
      const again = fresh();
      again.registerAnalysis('K', code);
      expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
      expect(await z(again, 'rides')).toEqual([7, 14, 21, 28]);
    });

    // a commit names what its act was about to write, and the engine may refuse that after it
    describe.each([['code', code], ['a record', record('z', 'rides')]])('and also %s of an agent', (_, holder) => {
      it.each([['code', formulaAnalysis({ expression: 'm * 9', name: 'z', table: 'rides' })], ['a record', record('z', 'rides')]])('where the write of %s after it was refused: the column is taken from the one that held it', async (__, def) => {
        const s = fresh();
        await s.declareAnalysis('K', { def: holder, cause: agent });
        const engine = (s as unknown as { runtime: { providerFor(t: string): DataProvider } }).runtime.providerFor('rides');
        const write = engine.materializeColumn;
        engine.materializeColumn = async () => reject('memory', 'materializeColumn', 'no-backend-connection', 'not now');
        expect(await s.declareAnalysis('L', { def, cause })).toMatchObject({ commit: { id: 's2' }, gap: { detail: 'not now' } });
        engine.materializeColumn = write;
        expect((await s.declareAnalysis('other', { def: record('z', 'rides'), cause })).commit!.value).toMatchObject({ supersedes: taken });
        const again = fresh();
        again.registerAnalysis('K', code);
        again.registerAnalysis('L', def);
        expect(await again.replay(s.log.records)).toMatchObject({ ok: true, landed: 3, filed: 0 });
        expect(await z(again, 'rides')).toEqual([7, 14, 21, 28]);
      });
    });

    it('nor is a column taken from code that computed no values for it, while that code still writes another', async () => {
      const two = defineAnalysis({
        ...code.def,
        id: 'K',
        readOutput: () => ({ ok: true, output: { as: 'columns', table: 'rides', columns: { z: { type: 'float' }, w: { type: 'float' } } } }),
      });
      const s = fresh();
      const engine = (s as unknown as { runtime: { providerFor(t: string): DataProvider } }).runtime.providerFor('rides');
      const write = engine.materializeColumn.bind(engine);
      let taking: ReturnType<typeof s.declareAnalysis> | undefined;
      engine.materializeColumn = async (...asked) => {
        engine.materializeColumn = write;
        taking = s.declareAnalysis('other', { def: record('w', 'rides'), cause });
        await taking;
        return write(...asked);
      };
      expect((await s.declareAnalysis('K', { def: two, cause: agent })).commit!.value).toMatchObject({ lands: ['z'] });
      expect((await taking!).commit!.value).not.toHaveProperty('supersedes');
      const again = fresh();
      again.registerAnalysis('K', two);
      expect(await again.replay(s.log.records)).toMatchObject({ ok: true, landed: 2 });
      expect(await z(again, 'rides', 'w')).toEqual([7, 14, 21, 28]);
    });

    it('in an ordered history, which opens whole or not at all', async () => {
      const saved = openOrderedHistory(fresh(), IDENTITY);
      await saved.session.declareAnalysis('K', { def: code, cause: agent });
      await saved.session.declareAnalysis('other', { def: record('z', 'rides'), cause });
      const { body, sha256 } = await saved.checkpoint();
      const again = await restoreOrderedHistory(() => {
        const session = fresh();
        session.registerAnalysis('K', code);
        return session;
      }, IDENTITY, body, sha256);
      expect([again.session.gaps(), await z(again.session, 'rides')]).toEqual([[], [7, 14, 21, 28]]);
    });
  });

  it('is a test still, where a record is in force under its id: `why` answers for it as in the session that was saved', async () => {
    const made = formulaAnalysis({ expression: 'm * 100', name: 'z', table: 'rides' });
    const test = defineAnalysis({ ...made.def, kind: 'test', test: { statistic: 'made up', pValue: () => 0.01 } });
    const def: DashboardDef = { ...defOver('rides', false), analyses: { K: test } };
    const s = buildDashboard(def, { analyses: allCalculations }).createSession();
    const step = (await s.declareAnalysis('K', { cause })).commit!.id;
    await s.declareAnalysis('K', { def: record('q', 'rides'), cause });
    const again = buildDashboard(def, { analyses: allCalculations }).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 0, tests: { carried: 1 } });
    for (const session of [s, again]) {
      session.seek(step);
      expect(await session.why({ kind: 'hypothesis', analysisId: 'K' })).toMatchObject({ ok: true });
    }
  });

  it('is a test still where it landed no column: `why` answers for it, and nothing else is there', async () => {
    const made = formulaAnalysis({ expression: 'm * 100', name: 'z', table: 'rides' });
    // it names a column, and has no values for it
    const test = defineAnalysis({ ...made.def, kind: 'test', test: { statistic: 'made up', pValue: () => 0.01 }, readOutput: () => ({ ok: true, output: { as: 'columns', table: 'rides', columns: { none: { type: 'float' } } } }) });
    const def: DashboardDef = { ...defOver('rides', false), analyses: { K: test } };
    const s = buildDashboard(def, { analyses: allCalculations }).createSession();
    expect((await s.declareAnalysis('K', { cause })).commit!.value).toMatchObject({ lands: [], pValue: 0.01 });
    const again = buildDashboard(def, { analyses: allCalculations }).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true, reran: 1, tests: { carried: 1 } });
    for (const session of [s, again]) expect(await session.why({ kind: 'hypothesis', analysisId: 'K' })).toMatchObject({ ok: true });
  });

  // a known limit: the commit names the analysis and no more, so nothing here can tell that this is not the code that ran
  it.each<[string, AnalysisSlot]>([
    ['other code', formulaAnalysis({ expression: 'm * 9', name: 'z', table: 'rides' })],
    ['a record', { builtin: 'formula', expression: 'm * 9', name: 'z', table: 'rides' }],
  ])('is performed with whatever this session has under the id, and no gap says that it is something else: %s', async (_, other) => {
    const { s, step } = await wroteOver('rides', 'q');
    const again = buildDashboard(defOver('rides', false), { analyses: allCalculations }).createSession();
    again.registerAnalysis('K', other);
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
    again.seek(step);
    expect(await z(again, 'rides')).toEqual([9, 18, 27, 36]);
  });

  it('is performed with the one code this session has under the id, also where the log holds steps of two', async () => {
    const s = buildDashboard(defOver('rides'), { analyses: allCalculations }).createSession();
    const steps = [(await s.declareAnalysis('K', { cause })).commit!.id];
    s.registerAnalysis('K', formulaAnalysis({ expression: 'm * 9', name: 'z', table: 'rides' }));
    steps.push((await s.declareAnalysis('K', { cause })).commit!.id);
    const again = buildDashboard(defOver('rides'), { analyses: allCalculations }).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
    for (const [n, step] of steps.entries()) {
      s.seek(step);
      again.seek(step);
      expect([await z(s, 'rides'), await z(again, 'rides')]).toEqual([n === 0 ? [100, 200, 300, 400] : [9, 18, 27, 36], [100, 200, 300, 400]]);
    }
  });

  // which code a refusal has is a question about the analysis that ran (`gapCodeFor`)
  it('is reported in the terms of what it ran where its values cannot land any more, and not of what is in force under its id', async () => {
    const summed = (name: string) => aggregateAnalysis({ name: 'made', table: 'rides', ops: 1, groupBy: [name === 'm' ? 'line' : 'id'], measures: [{ as: name, expr: { op: 'sum', args: [{ col: 'm' }] } }] });
    const filled = (name: string): DashboardDef => ({ ...defOver('rides', false), data: { rides: { rows: ROWS, key: 'id' }, made: { columns: { line: {}, m: {} }, filledBy: 'K' } }, analyses: { K: summed(name) } });
    const named: DashboardDef = { ...defOver('rides', false), data: { rides: { rows: ROWS.map((row) => ({ ...row, z: 0 })) as unknown as DataRow[], key: 'id' } } };
    const derived = { def: { builtin: 'derive', name: 'z', table: 'rides', column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: 'm' }, { lit: 1 }] } } } } as const;
    const cut: DashboardDef = { ...defOver('rides', false), data: { rides: { rows: ROWS, key: 'id' }, cut: { rows: ROWS, key: 'id' } } };
    for (const [here, there, ran, target] of [[defOver('rides', false), named, derived, 'z'], [filled('m'), filled('n'), {}, 'made'], [defOver('rides', false), cut, { def: CUT }, 'cut']] as const) {
      const s = buildDashboard(here, { analyses: allCalculations }).createSession();
      expect((await s.declareAnalysis('K', { ...ran, cause })).gap).toBeUndefined();
      await s.declareAnalysis('K', { def: record('q', 'rides'), cause });
      const again = buildDashboard(there, { analyses: allCalculations }).createSession();
      expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 1 });
      expect(again.gaps()).toMatchObject([{ code: 'derive-invalid', op: 'replay', target }]);
    }
  });

  it('is carried by an agent over an agent’s declaration, as a log may hold one, where nobody holds its column, and stays the definition’s step', async () => {
    const s = buildDashboard(defOver('rides'), { analyses: allCalculations }).createSession();
    await s.dispatch({ verb: 'annotate', target: '', note: 'start', cause });
    const start = s.log.records.at(-1)!.id;
    const step = (await s.declareAnalysis('K', { cause })).commit!.id;
    const later = (await s.declareAnalysis('K', { def: record('q', 'rides'), cause })).commit!.id;
    const again = buildDashboard(defOver('rides'), { analyses: allCalculations }).createSession();
    expect(await again.replay(s.log.records.map((one) => (one.id === later ? { ...one, value: { ...(one.value as object), declaredBy: 'agent' }, cause: { ...one.cause, requestedBy: 'agent' as const } } : one)))).toMatchObject({ ok: true, filed: 0 });
    expect(await again.bringOver(step, { as: 'agent' })).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('which analysis "K" holds, which the dashboard\'s definition declares') as unknown as string } });
    again.newPathAt(start, 'side'); // begins without that column
    const brought = await again.bringOver(step, { as: 'agent' });
    expect(brought).toMatchObject({ ok: true });
    expect((brought as { commit: { value: unknown } }).commit.value).toEqual({ id: 'K', table: 'rides', lands: ['z'], declares: false, declaredBy: 'definition' });
    expect(await z(again, 'rides')).toEqual([100, 200, 300, 400]);
    expect(again.analysisDeclaredBy('K')).toEqual({ by: 'act', commitId: later, actor: 'agent' });
  });
});
