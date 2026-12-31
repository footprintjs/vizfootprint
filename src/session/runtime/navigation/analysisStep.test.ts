/**
 * AN ANALYSIS STEP CARRIED TO ANOTHER PATH IS THE SAME STEP THERE.
 *
 * `bringOver` and `adoptPath` run the analysis again on the receiving path: what the
 * step ran, over the table it read (`../analysis/carriedStep.ts`,
 * `../../../branches/plans.ts`). It used to read the session's default table, and then
 * to run whatever was declared under its id by now: the answer said the step was
 * applied, and its numbers were another analysis's.
 *
 * It declares nothing. What is in force under the id stays in force and stays its
 * declarer's, on the walk and on a replay of it.
 */
import { flowChart } from 'footprintjs';
import { describe, expect, it, vi } from 'vitest';
import { type ColumnsOutput } from '../../../analysis/index.js';
import { allCalculations, defineAnalysis, formulaAnalysis, type DataRow } from '../../../calculations/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { buildDashboard, type AnalysisSlot, type DashboardDef } from '../../../def/index.js';
import type { AnalysisAct } from '../../namespaces.js';
import type { DeclareAnalysisOptions, InteractionSession } from '../../index.js';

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

/** A session on `main`, beside a path `side` that made these runs and nothing else; and their commits. */
const withSide = (...runs: readonly Run[]) => withSideOf(DEF, ...runs);
async function withSideOf(def: DashboardDef, ...runs: readonly Run[]): Promise<{ s: InteractionSession; steps: string[] }> {
  const s = buildDashboard(def, { analyses: allCalculations }).createSession();
  const start = (await s.dispatch({ verb: 'annotate', target: '', note: 'start', cause: by('user') })) as { commit: { id: string } };
  await s.dispatch({ verb: 'annotate', target: '', note: 'on main', cause: by('user') });
  expect(s.newPathAt(start.commit.id, 'side').ok).toBe(true);
  const steps: string[] = [];
  for (const [id, opts] of runs) steps.push((await s.declareAnalysis(id, opts)).commit!.id);
  expect(s.switchPath('main').ok).toBe(true);
  return { s, steps };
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
    const old = buildDashboard(DEF, { analyses: allCalculations }).createSession();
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
    const old = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    expect(await old.replay(s.log.records.map((record) => (record.id === steps[0] ? { ...record, value: { ...act, def: unnamed } } : record)))).toMatchObject({ ok: true });
    expect(await old.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('names no table, so its columns are for "data"; this act read "stops": name that table in the record') as unknown as string } });
  });

  /** What is in force under `M`: who declared it, and the record that a plain run of it runs. Asked last, as the run is a step too. */
  async function inForce(s: InteractionSession): Promise<{ by: unknown; runs: unknown }> {
    const by_ = s.analysisDeclaredBy('M');
    return { by: by_, runs: ((await s.declareAnalysis('M', { cause: by('user') })).commit!.value as AnalysisAct).def };
  }
  /** The log of `s`, replayed whole into a fresh session of the same dashboard. */
  async function replayed(s: InteractionSession, def: DashboardDef = DEF): Promise<InteractionSession> {
    const again = buildDashboard(def, { analyses: allCalculations }).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
    return again;
  }
  const notByAnAgent = (id: string, whose: string) =>
    `this step ran another declaration than the one in force under "${id}", ${whose}: an agent runs an analysis as it is declared now, or not at all — a person may bring the step over, or what it ran may be declared under another id`;
  const OF_STOPS = [{ id: 'a', m: 240 }, { id: 'b', m: 60 }];
  const BY_ID = { builtin: 'aggregate', name: 'by_id', ops: 1, groupBy: ['id'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } as const;

  // its id was declared again since, by a person: for the same table or another one, as the same kind of analysis or not
  it.each<[string, DeclareAnalysisOptions, DeclareAnalysisOptions, readonly [string, readonly string[], unknown]]>([
    ['another formula over the same rows', { def: times(2, 'stops') }, { def: times(3, 'stops') }, ['stops', ['id', 'm'], OF_STOPS]],
    ['a column of another table', { def: times(2, 'legs'), table: 'legs' }, { def: times(3, 'stops') }, ['legs', ['id', 'm'], [{ id: 'a', m: 10 }, { id: 'y', m: 14 }]]],
    ['a column of one table, made from the rows of another', { def: times(2, 'stops'), table: 'legs' }, { def: times(3, 'stops') }, ['stops', ['id', 'm'], [{ id: 'a', m: 10 }, { id: 'b', m: null }]]],
    ['a statistic', { def: times(2, 'stops') }, { def: MEANS }, ['stops', ['id', 'm'], OF_STOPS]],
    ['a summary', { def: BY_ID }, { def: { ...BY_ID, measures: [{ as: 'n', expr: { op: 'count', args: [{ col: 'minutes' }] } }] } }, ['by_id', ['id', 'total'], [{ id: 'a', total: 120 }, { id: 'b', total: 30 }]]],
  ])('runs the record it ran where its id is now %s, and leaves that one in force', async (_, step, later, [table, columns, rows]) => {
    const { s, steps } = await withSide(['M', { ...step, cause: by('user') }]);
    const mine = await s.declareAnalysis('M', { ...later, cause: by('user') });
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    const { id, value } = s.log.records.at(-1)!;
    expect(brought).toMatchObject({ ok: true, commit: { id } });
    // the commit is the step's own, and says that it declares nothing and whose it is
    expect(value).toEqual({ ...(s.log.records.find((record) => record.id === steps[0])!.value as AnalysisAct), declares: false, declaredBy: 'user' });
    for (const session of [await replayed(s), s]) {
      expect(await rowsOf(session, table, columns)).toEqual(rows);
      expect(await inForce(session)).toEqual({ by: { by: 'act', commitId: mine.commit!.id, actor: 'user' }, runs: (mine.commit!.value as AnalysisAct).def });
    }
  });

  it('says nothing of the kind where it runs what is in force', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: true, commit: { value: { id: 'M', table: 'stops', def: { expression: 'minutes * 2' } } } });
    expect((brought as { commit: { value: object } }).commit.value).not.toHaveProperty('declares');
  });

  it('is a plain change to nobody: two paths with the same step are the same, whichever carried it', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    await s.declareAnalysis('M', { def: times(3, 'stops'), cause: by('user') });
    expect(await s.compare('main', 'side')).toMatchObject({ ok: true, changed: [{}], onlyA: [], onlyB: [] });
    await s.bringOver(steps[0]!, { as: 'user' });
    expect(await s.compare('main', 'side')).toMatchObject({ ok: true, changed: [], onlyA: [], onlyB: [] });
  });

  it('carries every step of a path with its own record, and a carried step can be carried on', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }], ['M', { def: times(3, 'stops'), cause: by('user') }]);
    const adopted = await s.adoptPath('side', { as: 'user' });
    expect(adopted).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    const [first, second] = adopted.ok ? adopted.steps.map((step) => step.landedAs!) : [];
    for (const session of [await replayed(s), s]) {
      session.seek(first!);
      expect(await rowsOf(session, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
      session.seek(second!);
      expect(await rowsOf(session, 'stops', ['id', 'm'])).toEqual([{ id: 'a', m: 360 }, { id: 'b', m: 90 }]);
      expect(session.analysisDeclaredBy('M')).toEqual({ by: 'act', commitId: steps[1], actor: 'user' });
    }
    expect(await s.bringOver(first!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { def: { expression: 'minutes * 2' }, declares: false }, cause: { replayedFrom: first } } });
  });

  it('carries a test as the test it was, and its result is counted here', async () => {
    const over = (y: string) => ({ builtin: 'correlation', x: 'minutes', y }) as const;
    const rows = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, minutes: i, near: i + (i % 3), far: (i * 7) % 5 })) as unknown as DataRow[];
    const def: DashboardDef = { data: { stops: { rows, key: 'id' } }, defaultTable: 'stops', actors: DEF.actors };
    const { s, steps } = await withSideOf(def, ['M', { def: over('near'), cause: by('user') }]);
    const mine = await s.declareAnalysis('M', { def: over('far'), cause: by('user') });
    const ran = s.log.records.find((record) => record.id === steps[0])!.value as { pValue: number };
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true, commit: { field: 'pValue', value: { def: { y: 'near' }, declares: false, pValue: ran.pValue } } });
    expect(s.ledger()).toHaveLength(3);
    const again = await replayed(s, def);
    expect(again.ledger()).toEqual(s.ledger().map((row) => ({ ...row, timestamp: expect.any(Number) as unknown as number })));
    for (const session of [again, s]) expect(await inForce(session)).toEqual({ by: { by: 'act', commitId: mine.commit!.id, actor: 'user' }, runs: (mine.commit!.value as AnalysisAct).def });
  });

  it('runs its own record also where the host registered code under its id since', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    s.registerAnalysis('M', formulaAnalysis({ expression: 'minutes * 100', name: 'm', table: 'stops' }));
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { declares: false } } });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
    expect(s.analysisDeclaredBy('M')).toEqual({ by: 'host' });
  });

  // over this path's rows it would be another answer under the same name (`../analysis/givenRows.ts`)
  const HANDED = [{ id: 'a', region: 'north', minutes: 7 }, { id: 'b', region: 'south', minutes: 9 }];
  it.each<[string, Run]>([
    ['a column', ['M', { def: times(2, 'stops'), input: HANDED, cause: by('user') }]],
    ['a summary', ['cut', { input: HANDED, cause: by('user') }]],
    ['a statistic, which leaves nothing behind', ['means', { input: HANDED, cause: by('user') }]],
    ['code', ['coded', { table: 'legs', input: [{ id: 'a', minutes: 7 }], cause: by('user') }]],
  ])('is not carried where the app handed in its rows, as no log has them: %s', async (_, step) => {
    const { s, steps } = await withSide(step, ['mine', { def: DOUBLE, table: 'legs', cause: by('user') }]);
    const opened = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    expect(await opened.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
    opened.newPathAt(steps[1]!, 'side');
    opened.newPathAt(s.log.records[1]!.id, 'here');
    for (const session of [s, opened]) {
      const [before, why] = [session.log.records.length, `commit ${steps[0]!} ran analysis "${step[0]}" over rows that the app handed in, and no log carries them: over this path's rows it would be another answer — run it again here, with the rows it is to have`];
      expect(await session.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'bringOver', target: step[0], detail: why } });
      expect(session.log.records).toHaveLength(before);
      // the rest of its path comes over without it
      expect(await session.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 1, skipped: 1, steps: [{ commitId: steps[0], applied: false, skippedReason: why }, { commitId: steps[1], applied: true }] });
    }
  });

  // …and neither is one whose answer a replay did not make again, as it read what is not here (`../replay/notMade.ts`)
  describe('that read a column which is not here once the session is opened again', () => {
    const RISK = { builtin: 'formula', expression: 'minutes * 2', name: 'risk', table: 'stops' } as const;
    const TENFOLD = DEF.data!['stops']!.rows!.map((row) => ({ ...row, minutes: Number(row['minutes']) * 10 })) as DataRow[];
    /** Code that lands 1 where the risk is high. */
    const grade = (inputs: readonly string[]): AnalysisSlot => defineAnalysis<readonly DataRow[], ColumnsOutput>({
      id: 'grade',
      kind: 'transform',
      produces: 'columns',
      inputs: inputs.map((column) => ({ column })),
      build: () => flowChart<Record<string, unknown>>('look', (scope) => scope.$setValue('grade', scope.$getArgs<{ values: unknown }>().values), 'look').build(),
      toRunInput: (rows) => ({ values: rows.map((row) => (Number(row['risk']) > 1000 ? 1 : 0)) }),
      readOutput: () => ({ ok: true, output: { as: 'columns', table: 'stops', columns: { grade: { type: 'int' } } } }),
    });
    const SHARES = { builtin: 'aggregate', name: 'by_region', table: 'stops', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } as const;
    const onRisk = async (s: InteractionSession): Promise<void> => { expect(await s.dispatch({ verb: 'filter', viewId: 'sheet', field: 'risk', range: [1000, 9999], cause: by('user') })).toMatchObject({ ok: true }); };

    /**
     * Two paths after a column that both have: one with this step, and one to bring it to. The session, and the same one
     * opened again, stand on the second one. `log`: what of the log is written another way.
     */
    async function apart(analyses: DashboardDef['analyses'], step: Run, { given = true, before, log = (wire) => wire, there = analyses }: { given?: boolean; before?: (s: InteractionSession) => Promise<void>; log?: (wire: string) => string; there?: DashboardDef['analyses'] } = {}) {
      const def: DashboardDef = { ...DEF, analyses };
      const s = buildDashboard(def, { analyses: allCalculations }).createSession();
      const risk = (await s.declareAnalysis('risk', { ...(analyses!['risk'] === undefined ? { def: RISK } : {}), ...(given ? { input: TENFOLD } : {}), cause: by('user') })).commit!.id;
      await before?.(s);
      const fork = s.log.records.at(-1)!.id;
      const at = (await s.declareAnalysis(step[0], step[1])).commit!.id;
      const opened = buildDashboard({ ...def, analyses: there }, { analyses: allCalculations }).createSession();
      expect(await opened.replay(log(JSON.stringify(s.log.records)))).toMatchObject({ ok: true });
      for (const session of [s, opened]) session.newPathAt(fork, 'here');
      return { s, opened, risk, at };
    }
    const reads = (at: string, id: string, risk: string): string => {
      const landed = `column "risk" on table "stops", which commit ${risk} landed and which`;
      const read = id === 'grade' ? ` over table "stops", where commit ${risk} had landed column "risk", which this session could not make again: its answer may depend on it, so `
        : id === 'by_region' ? `, and would read its rows here under the pick of view "sheet" on ${landed} is not here: ` : ` over ${landed} this session could not make again: `;
      return `commit ${at} ran analysis "${id}"${read}this step is not carried — ${id === 'by_region' ? 'clear that pick first' : `run analysis "${id}" here again, once what it reads is here`}`;
    };

    it.each<[string, DashboardDef['analyses'], Run, string, unknown, ((s: InteractionSession) => Promise<void>)?]>([
      ['code, which says that it reads nothing', { grade: grade([]) }, ['grade', { cause: by('user') }], 'grade', [{ id: 'a', grade: 1 }, { id: 'b', grade: 0 }]],
      ['code, which says that it reads it', { grade: grade(['risk']) }, ['grade', { cause: by('user') }], 'grade', [{ id: 'a', grade: 1 }, { id: 'b', grade: 0 }]],
      ['a calculation of the library', {}, ['more', { def: { ...RISK, expression: 'risk + 1', name: 'more' }, cause: by('user') }], 'more', [{ id: 'a', more: 2401 }, { id: 'b', more: 601 }]],
      ['a summary of the rows that a pick on it leaves', {}, ['by_region', { def: SHARES, cause: by('user') }], 'by_region', [{ region: 'north', total: 120 }], onRisk],
    ])('is not carried there: %s', async (_, analyses, step, name, values, before) => {
      const { s, opened, risk, at } = await apart(analyses, step, { before });
      const shown = (session: InteractionSession): Promise<unknown> => (name === 'by_region' ? rowsOf(session, name) : rowsOf(session, 'stops', ['id', name]));
      expect(await s.bringOver(at, { as: 'user' })).toMatchObject({ ok: true });
      if (before === undefined) expect(await shown(s)).toEqual(values);

      const [commits, missing] = [opened.log.records.length, await shown(opened)];
      const detail = reads(at, step[0], risk);
      expect(await opened.bringOver(at, { as: 'user' })).toMatchObject({ ok: false, gap: { code: 'needs-column', op: 'bringOver', target: step[0], detail } });
      expect([opened.log.records.length, await shown(opened)]).toEqual([commits, missing]);
      // …and once the app has run the missing one again here, the step itself is run again. What ran under a pick is asked again under it
      expect(await opened.declareAnalysis('risk', { def: RISK, input: TENFOLD, cause: by('user') })).toHaveProperty('commit');
      const brought = await opened.bringOver(at, { as: 'user' });
      if (before !== undefined) return expect(brought).toMatchObject({ ok: true });
      expect(brought).toMatchObject({ ok: false, gap: { detail } });
      expect(await opened.declareAnalysis(step[0], step[1])).toHaveProperty('commit');
      expect(await shown(opened)).toEqual(values);
    });

    it('is not carried over a table that is not here either', async () => {
      const { opened, at } = await apart({ risk: { ...SHARES, name: 'risk' } }, ['half', { def: { ...RISK, expression: 'total / 2', name: 'half', table: 'risk' }, table: 'risk', cause: by('user') }]);
      expect(await opened.bringOver(at, { as: 'user' })).toMatchObject({ ok: false, gap: { code: 'needs-backend-data', op: 'bringOver', target: 'half', detail: expect.stringContaining('over table "risk"') as unknown as string } });
    });

    const code = formulaAnalysis({ expression: 'minutes * 2', name: 'risk', table: 'stops' });
    const without = { grade: grade([]) };
    // as 11.7.0 wrote the commit of that step: without what it landed
    const older = (wire: string): string => wire.replace(/"lands":\["grade"\],|,"lands":\["grade"\]/, '');
    it.each<[string, Parameters<typeof apart>[2], boolean]>([
      ['is not carried where the act of that column failed', { given: false, there: without }, false],
      ['is not carried beside a column over handed-in rows where 11.7.0 recorded the step', { log: older }, false],
      ['is carried, as that version did, where 11.7.0 recorded it and the act of that column failed', { given: false, there: without, log: older }, true],
    ])('%s', async (_, options, carried) => {
      const { opened, at } = await apart({ risk: code, grade: grade([]) }, ['grade', { cause: by('user') }], options);
      expect(await rowsOf(opened, 'stops', ['risk'])).toContain('has no column "risk"');
      expect(await opened.bringOver(at, { as: 'user' })).toMatchObject(carried ? { ok: true } : { ok: false, gap: { code: 'needs-column', target: 'grade' } });
    });
  });

  it('is carried where the rows that the app handed in give what the table gives', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), input: [{ id: 'b', region: 'south', minutes: 30 }, { id: 'a', region: 'north', minutes: 120 }], cause: by('user') }]);
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
  });

  describe('over its table\'s rows with some of their columns, as an app hands in that keeps its own list', () => {
    /** Code that lands which cells its rows had. */
    const cells = defineAnalysis<readonly DataRow[], ColumnsOutput>({
      id: 'cells',
      kind: 'transform',
      produces: 'columns',
      inputs: [],
      build: () => flowChart<Record<string, unknown>>('look', (scope) => scope.$setValue('seen', scope.$getArgs<{ cells: readonly string[] }>().cells), 'look').build(),
      toRunInput: (rows) => ({ cells: rows.map((row) => Object.keys(row).join()) }),
      readOutput: () => ({ ok: true, output: { as: 'columns', table: 'stops', columns: { seen: { type: 'string' } } } }),
    });
    const ALL = ['id', 'region', 'minutes'] as const;
    const list = (columns: readonly string[]): DataRow[] => DEF.data!['stops']!.rows!.map((row) => Object.fromEntries(columns.map((name) => [name, name === 'm' ? Number(row['minutes']) * 2 : row[name]])) as DataRow);

    it.each<[Actor, readonly string[], string]>([
      ['user', ALL, 'id,region,minutes'],
      ['agent', ALL, 'id,region,minutes'],
      ['user', ['minutes', 'm', 'id'], 'minutes,id'], // this path has no column `m`
    ])('is carried by the %s over this path\'s rows with no others: %s', async (as, columns, seen) => {
      const def: DashboardDef = { ...DEF, analyses: { ...DEF.analyses, cells } };
      const { s, steps } = await withSideOf(def, ['M', { def: times(2, 'stops'), cause: by('user') }], ['cells', { input: list(columns), cause: by('user') }]);
      const said = (at: string): unknown => (s.log.records.find(({ id }) => id === at)!.value as AnalysisAct).rows;
      expect(said(steps[1]!)).toEqual({ columns });
      const opened = buildDashboard(def, { analyses: allCalculations }).createSession();
      expect(await opened.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
      opened.newPathAt(steps[1]!, 'side');
      opened.newPathAt(s.log.records[1]!.id, 'here');

      for (const session of [s, opened]) {
        // this path has a column of its own, which the step's rows had not
        await session.declareAnalysis('more', { def: { ...times(3, 'stops'), name: 'more' }, cause: by('user') });
        expect(await session.bringOver(steps[1]!, { as })).toMatchObject({ ok: true });
        expect((session.log.records.at(-1)!.value as AnalysisAct).rows).toEqual({ columns });
        expect(await rowsOf(session, 'stops', ['id', 'seen'])).toEqual([{ id: 'a', seen }, { id: 'b', seen }]);
      }
      // …and it is made again like that
      const last = buildDashboard(def, { analyses: allCalculations }).createSession();
      expect(await last.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
      expect(await rowsOf(last, 'stops', ['id', 'seen'])).toEqual([{ id: 'a', seen }, { id: 'b', seen }]);
    });

    it('leaves a row without a key without a value here too', async () => {
      const rows = DEF.data!['stops']!.rows!.map((row, at) => (at === 1 ? { ...row, id: null } : row)) as DataRow[];
      const def: DashboardDef = { ...DEF, data: { ...DEF.data, stops: { rows, key: 'id' } } };
      const { s, steps } = await withSideOf(def, ['M', { def: times(2, 'stops'), input: rows.map((row) => ({ ...row })), cause: by('user') }]);
      expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true });
      expect(await rowsOf(s, 'stops', ['minutes', 'm'])).toMatchObject([{ minutes: 120, m: 240 }, { minutes: 30, m: null }]);
    });
  });

  const CODED = [{ id: 'a', m: 10 }, { id: 'y', m: 14 }];
  // no commit carries code, so the session keeps what it ran
  it.each<[string, (s: InteractionSession) => unknown, boolean]>([
    ['the same code', () => undefined, false],
    ['a record that an act declared', (s) => s.declareAnalysis('coded', { def: times(3, 'legs'), table: 'legs', cause: by('user') }), true],
    ['a record that an act brought, though its commit did not land', (s) => s.declareAnalysis('coded', { def: times(3, 'legs'), table: 'nowhere', cause: by('user') }), true],
    ['a record that the host registered', (s) => s.registerAnalysis('coded', times(3, 'legs')), true],
    ['other code that the host registered', (s) => s.registerAnalysis('coded', formulaAnalysis({ expression: 'minutes * 3', name: 'm', table: 'legs' })), true],
  ])('runs the code it ran where its id is now %s, and leaves that in force', async (_, later, changes) => {
    const { s, steps } = await withSide(['coded', { table: 'legs', cause: by('user') }]);
    await later(s);
    const declarer = s.analysisDeclaredBy('coded');
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: true });
    // its commit is the step's own and says whose it is, and says so where something else is in force: a replay puts no end to that
    expect((brought as { commit: { value: unknown } }).commit.value).toEqual({ id: 'coded', table: 'legs', lands: ['m'], ...(changes ? { declares: false } : {}), declaredBy: 'definition' });
    expect(s.analysisDeclaredBy('coded')).toEqual(declarer);
    for (const session of [await replayed(s), s]) expect(await rowsOf(session, 'legs', ['id', 'm'])).toEqual(CODED);
    // and carried on from there
    expect(await s.bringOver((brought as { commit: { id: string } }).commit.id, { as: 'user' })).toMatchObject({ ok: true });
    expect(await rowsOf(s, 'legs', ['id', 'm'])).toEqual(CODED);
  });

  it('runs the code that an act brought, too', async () => {
    const { s, steps } = await withSide(['coded', { def: formulaAnalysis({ expression: 'minutes * 4', name: 'm', table: 'legs' }), table: 'legs', cause: by('user') }]);
    s.registerAnalysis('coded', times(3, 'legs'));
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true });
    expect(await rowsOf(s, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 20 }, { id: 'y', m: 28 }]);
  });

  const doubled = () => formulaAnalysis({ expression: 'minutes * 2', name: 'm', table: 'stops' });
  const OURS = doubled();
  // a page may register its code each time a screen opens: it is the same code while it is the same module
  it.each<[string, DashboardDef, (s: InteractionSession) => unknown, DeclareAnalysisOptions, AnalysisSlot]>([
    ['the definition’s own', { ...DEF, analyses: { M: OURS } }, () => undefined, {}, OURS],
    ['registered before the step, too', DEF, (s) => s.registerAnalysis('M', OURS), {}, OURS],
    ['brought by a person’s act', DEF, () => undefined, { def: OURS }, OURS],
  ])('is carried by an agent where the host registered the very same code again: %s', async (_, def, before, brings, again) => {
    const s = buildDashboard(def, { analyses: allCalculations }).createSession();
    before(s);
    const start = (await s.dispatch({ verb: 'annotate', target: '', note: 'start', cause: by('user') })) as { commit: { id: string } };
    await s.dispatch({ verb: 'annotate', target: '', note: 'on main', cause: by('user') });
    s.newPathAt(start.commit.id, 'side');
    const step = (await s.declareAnalysis('M', { ...brings, cause: by('user') })).commit!.id;
    s.switchPath('main');
    s.registerAnalysis('M', again);
    expect(await s.bringOver(step, { as: 'agent' })).toMatchObject({ ok: true, commit: { value: { id: 'M', table: 'stops' } } });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
    // it declared nothing, and an act of the agent that brings that code is a declaration of its own, as ever
    expect(s.analysisDeclaredBy('M')).toEqual({ by: 'host' });
    expect(await s.declareAnalysis('M', { def: again, cause: by('agent') })).toMatchObject({ gap: { detail: expect.stringContaining('analysis "M" is the host\'s own') as unknown as string } });
    // and once more from a log, where the step ran what the session itself declares
    const later = buildDashboard({ ...DEF, analyses: { M: again } }, { analyses: allCalculations }).createSession();
    expect(await later.replay(s.log.records.slice(0, 3))).toMatchObject({ ok: true, filed: 0 });
    later.switchPath('main');
    later.registerAnalysis('M', again);
    expect(await later.bringOver(step, { as: 'agent' })).toMatchObject({ ok: true });
  });

  it('runs code as it was when the step ran, where the host registered other code since; an agent carries it no more', async () => {
    const { s, steps } = await withSide(['M', { def: doubled(), cause: by('user') }]);
    s.registerAnalysis('M', formulaAnalysis({ expression: 'minutes * 3', name: 'm', table: 'stops' }));
    expect(await s.bringOver(steps[0]!, { as: 'agent' })).toMatchObject({ ok: false, gap: { detail: notByAnAgent('M', 'which the host registered') } });
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: true, commit: { value: { id: 'M', table: 'stops' } } });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
    // a plain run is of what is in force, and the step carried here can be carried on as it was
    await s.declareAnalysis('M', { cause: by('user') });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual([{ id: 'a', m: 360 }, { id: 'b', m: 90 }]);
    expect(await s.bringOver((brought as { commit: { id: string } }).commit.id, { as: 'user' })).toMatchObject({ ok: true });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
  });

  it.each<[string, () => AnalysisSlot]>([
    ['other code', () => formulaAnalysis({ expression: 'minutes * 3', name: 'm', table: 'stops' })],
    ['the same calculation, made anew: nobody can tell that it is the same', doubled],
    ['a module of its own around the same def', () => ({ ...OURS, run: formulaAnalysis({ expression: 'minutes * 3', name: 'm', table: 'stops' }).run })],
    ['a record', () => times(2, 'stops')],
  ])('is not carried by an agent where the host registered something else since: %s', async (_, since) => {
    const { s, steps } = await withSideOf({ ...DEF, analyses: { M: OURS } }, ['M', { cause: by('user') }]);
    expect(await s.bringOver(steps[0]!, { as: 'agent' })).toMatchObject({ ok: true, commit: { value: { id: 'M', table: 'stops' } } });
    s.registerAnalysis('M', since());
    const before = s.log.records.length;
    expect(await s.bringOver(steps[0]!, { as: 'agent' })).toMatchObject({ ok: false, gap: { detail: notByAnAgent('M', 'which the host registered') } });
    expect(s.log.records).toHaveLength(before);
  });

  it('hands what it ran to its own act and to no other: the same action again, or a copy of it, is a plain run', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    await s.declareAnalysis('M', { def: times(3, 'stops'), cause: by('user') });
    const lastRan = (): string => (s.log.records.at(-1)!.value as { def: { expression: string } }).def.expression;
    const dispatch = s.dispatch.bind(s);
    const door = vi.spyOn(s, 'dispatch');
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true });
    expect(lastRan()).toBe('minutes * 2');
    expect(await dispatch(door.mock.calls[0]![0])).toMatchObject({ ok: true });
    expect(lastRan()).toBe('minutes * 3');
    door.mockImplementation((action, opts) => dispatch(structuredClone(action), opts));
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true });
    expect(lastRan()).toBe('minutes * 3');
  });

  // what it runs is settled by the step, so nothing that comes between the call and its act changes it
  const inTheSameTurn: [string, (s: InteractionSession) => unknown][] = [
    ['the host registers a record', (s) => s.registerAnalysis('M', times(3, 'stops'))],
    ['the host registers code', (s) => s.registerAnalysis('M', formulaAnalysis({ expression: 'minutes * 3', name: 'm', table: 'stops' }))],
    ['a person’s act brings a record, and is refused', (s) => s.declareAnalysis('M', { def: times(3, 'stops'), table: 'nowhere', cause: by('user') })],
  ];
  it.each(inTheSameTurn)('runs what its step ran also where %s in the same turn', async (_, meanwhile) => {
    for (const step of [times(2, 'stops'), formulaAnalysis({ expression: 'minutes * 2', name: 'm', table: 'stops' })])
      for (const carry of [(s: InteractionSession, id: string) => s.bringOver(id, { as: 'user' }), (s: InteractionSession) => s.adoptPath('side', { as: 'user' })]) {
        const { s, steps } = await withSide(['M', { def: step, cause: by('user') }]);
        const carrying = carry(s, steps[0]!);
        await meanwhile(s);
        expect(await carrying).toMatchObject({ ok: true });
        expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
      }
  });

  it.each<Actor>(['user', 'agent'])('runs its own record or, for an agent, none, whenever its id is taken while a path is adopted: %s', async (as) => {
    const landed = new Set<unknown>();
    for (let lag = 0; lag < 120; lag += 1) {
      const { s } = await withSide(['mine', { def: DOUBLE, cause: by('agent') }], ['M', { def: times(2, 'stops'), cause: by('agent') }]);
      const adopting = s.adoptPath('side', { as });
      for (let i = 0; i < lag; i += 1) await null;
      s.registerAnalysis('M', times(3, 'stops'));
      const adopted = await adopting;
      const step = adopted.ok ? adopted.steps[1]! : undefined;
      landed.add(step!.applied ? (s.log.records.find((record) => record.id === step!.landedAs)!.value as { def: { expression: string } }).def.expression : 'nothing');
    }
    expect([...landed].sort()).toEqual(as === 'user' ? ['minutes * 2'] : ['minutes * 2', 'nothing']);
  });

  it('is not carried by an agent where a person declared its id since: the rest of its path is adopted, and the reason says who can', async () => {
    const { s } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }], ['means', { cause: by('user') }]);
    const mine = await s.declareAnalysis('M', { def: times(3, 'stops'), cause: by('user') });
    const skippedReason = notByAnAgent('M', `which a user's act declared (commit ${mine.commit!.id})`);
    expect(await s.adoptPath('side', { as: 'agent' })).toMatchObject({ ok: true, applied: 1, skipped: 1, steps: [{ applied: false, skippedReason }, { applied: true }] });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual([{ id: 'a', m: 360 }, { id: 'b', m: 90 }]);
  });

  it('is not carried by an agent where a person’s act brought what is in force and did not land, either', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('agent') }]);
    expect(await s.declareAnalysis('M', { def: times(3, 'stops'), table: 'nowhere', cause: by('user') })).not.toHaveProperty('commit');
    expect(await s.bringOver(steps[0]!, { as: 'agent' })).toMatchObject({ ok: false, gap: { detail: notByAnAgent('M', "which a user's act brought, though its commit did not land") } });
  });

  it('is carried by an agent where an agent declared its id since, and the later record stays in force', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), table: 'legs', cause: by('agent') }]);
    const later = await s.declareAnalysis('M', { def: times(3, 'legs'), table: 'legs', cause: by('agent') });
    expect(await s.bringOver(steps[0]!, { as: 'agent' })).toMatchObject({ ok: true, commit: { value: { declares: false } } });
    for (const session of [await replayed(s), s]) {
      expect(await rowsOf(session, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 10 }, { id: 'y', m: 14 }]);
      expect(await inForce(session)).toEqual({ by: { by: 'act', commitId: later.commit!.id, actor: 'agent' }, runs: (later.commit!.value as AnalysisAct).def });
    }
  });

  it.each<Actor>(['user', 'agent'])('declares its id after all where its own record came into force while the act of the %s ran, and a replay says the same', async (actor) => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('agent') }], ['M', { def: times(3, 'stops'), cause: by('agent') }]);
    const carrying = s.bringOver(steps[0]!, { as: actor });
    // a person brings the step's very record again: refused, and in force all the same, as that person's
    expect(await s.declareAnalysis('M', { def: times(2, 'stops'), table: 'nowhere', cause: by('user') })).not.toHaveProperty('commit');
    const brought = await carrying;
    expect(brought).toMatchObject({ ok: true, commit: { value: { def: { expression: 'minutes * 2' } } } });
    const { commit } = brought as { commit: { id: string; value: AnalysisAct } };
    expect(commit.value).not.toHaveProperty('declares');
    for (const session of [await replayed(s), s]) expect(await inForce(session)).toEqual({ by: { by: 'act', commitId: commit.id, actor: 'user' }, runs: commit.value.def });
  });

  it('is the declaration of its id in a log that holds only the path it was carried to: no other is known there', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('agent') }], ['M', { def: times(3, 'stops'), cause: by('agent') }]);
    const brought = (await s.bringOver(steps[0]!, { as: 'user' })) as { commit: { id: string; value: AnalysisAct } };
    expect(brought.commit.value.declares).toBe(false);
    const again = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    expect(await again.replay(s.log.records.filter((record) => !steps.includes(record.id)))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(await rowsOf(again, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
    // the step can be carried on, and it is the agent's there too, whoever carried it: the agent may correct it
    expect(brought.commit.value.declaredBy).toBe('agent');
    expect(await again.bringOver(brought.commit.id, { as: 'user' })).toMatchObject({ ok: true });
    expect(await inForce(again)).toEqual({ by: { by: 'act', commitId: brought.commit.id, actor: 'agent' }, runs: brought.commit.value.def });
    for (const session of [s, again]) expect(await session.declareAnalysis('M', { def: times(4, 'stops'), cause: by('agent') })).toMatchObject({ materialized: ['m'] });
  });

  it('stays a person’s in such a log where an agent carried it: the agent takes neither its id nor its column', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    const brought = (await s.bringOver(steps[0]!, { as: 'agent' })) as { commit: { id: string; value: AnalysisAct } };
    expect(brought.commit.value).toMatchObject({ declaredBy: 'user' });
    const again = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    expect(await again.replay(s.log.records.filter((record) => !steps.includes(record.id)))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(await inForce(again)).toEqual({ by: { by: 'act', commitId: brought.commit.id, actor: 'user' }, runs: brought.commit.value.def });
    for (const session of [s, again]) {
      for (const id of ['M', 'other']) expect(await session.declareAnalysis(id, { def: times(4, 'stops'), cause: by('agent') })).toMatchObject({ gap: { detail: expect.stringContaining("a user's act") as unknown as string } });
      expect(await rowsOf(session, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
    }
  });

  it('leaves the dashboard its own analysis in such a log: a person may carry the step on, and an agent may not', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('agent') }], ['M', { def: times(3, 'stops'), cause: by('agent') }]);
    const brought = (await s.bringOver(steps[0]!, { as: 'user' })) as { commit: { id: string } };
    const again = buildDashboard({ ...DEF, analyses: { M: times(9, 'stops') } }, { analyses: allCalculations }).createSession();
    expect(await again.replay(s.log.records.filter((record) => !steps.includes(record.id)))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(await rowsOf(again, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
    expect(await again.bringOver(brought.commit.id, { as: 'agent' })).toMatchObject({ ok: false, gap: { detail: notByAnAgent('M', "which the dashboard's definition declares") } });
    expect(await again.bringOver(brought.commit.id, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { def: { expression: 'minutes * 2' }, declares: false } } });
    expect(await inForce(again)).toMatchObject({ by: { by: 'definition' }, runs: { expression: 'minutes * 9' } });
  });

  it('is carried with the record it ran, also where that makes a column for one table from the rows of another', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), cause: by('user') }]);
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { table: 'stops', landsOn: 'legs' } } });
    expect(await rowsOf(s, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 240 }, { id: 'y', m: null }]);
  });

  it('leaves an assistant its own analysis: what it corrected on a path that a person adopts, it may correct again', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), table: 'legs', cause: by('agent') }], ['M', { def: times(3, 'legs'), table: 'legs', cause: by('agent') }]);
    expect(await s.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    const again = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true });
    for (const session of [s, again]) {
      expect(await rowsOf(session, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 15 }, { id: 'y', m: 21 }]);
      expect(session.analysisDeclaredBy('M')).toEqual({ by: 'act', commitId: steps[1], actor: 'agent' });
      expect((await session.declareAnalysis('M', { def: times(4, 'legs'), table: 'legs', cause: by('agent') })).materialized).toEqual(['m']);
      expect(await rowsOf(session, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 20 }, { id: 'y', m: 28 }]);
    }
  });

  it('leaves a log that opens again after what comes next: a person takes the assistant’s column, and then its record', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), table: 'legs', cause: by('agent') }], ['M', { def: times(3, 'legs'), table: 'legs', cause: by('agent') }]);
    await s.bringOver(steps[0]!, { as: 'user' });
    // the carry left M the assistant's, so both acts say whose it was, and a replay checks what they say
    const taken = await s.declareAnalysis('other', { def: times(5, 'legs'), table: 'legs', cause: by('user') });
    expect(taken.commit!.value).toMatchObject({ supersedes: [{ kind: 'column', name: 'm', table: 'legs', heldBy: 'M' }] });
    expect((await s.declareAnalysis('M', { def: times(3, 'legs'), table: 'legs', cause: by('user') })).commit!.value).toMatchObject({ adopts: true });
    expect(await rowsOf(await replayed(s), 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 15 }, { id: 'y', m: 21 }]);
  });

  it('is not carried where its table is not: a table cut on the other path is not on this one', async () => {
    const { s, steps } = await withSide(['cut', { cause: by('user') }], ['mine', { def: { ...DOUBLE, expression: 'total * 2' }, table: 'by_region', cause: by('user') }]);
    const brought = await s.bringOver(steps[1]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('"by_region"') as unknown as string } });
  });
});
