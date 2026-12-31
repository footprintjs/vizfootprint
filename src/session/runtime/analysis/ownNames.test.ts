/**
 * WHOSE LIST SAYS WHICH COLUMNS A TABLE HAS ITSELF. The session has one, from when it last read the table, and the engine may
 * say something else by now. A column is kept off its table only on the engine's word, the commit names what is written, and
 * nothing else is written: also not where the engine says something else again a moment later.
 */
import { describe, expect, it } from 'vitest';
import { flowChart } from 'footprintjs';
import type { ColumnsOutput } from '../../../analysis/index.js';
import { allCalculations, defineAnalysis, type DataRow } from '../../../calculations/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { memoryProvider, reject } from '../../../data/index.js';
import { buildDashboard, type BuiltinAnalysisDecl } from '../../../def/index.js';
import type { InteractionSession } from '../../index.js';
import type { AnalysisAct } from '../../namespaces.js';
import { refusalNow } from '../../refusalNow.js';

const by = (who: Actor): Cause => ({ requestedBy: who, computedBy: who });
const STOPS = [['a', 1], ['b', 2], ['c', 3]].map(([id, size]) => ({ id, size, zone: size })) as unknown as DataRow[];
const LEGS = [['r1', 'a', 'b'], ['r2', 'b', 'c']].map(([id, from, to]) => ({ id, from, to })) as unknown as DataRow[];
const formula = (name: string): BuiltinAnalysisDecl => ({ builtin: 'formula', expression: 'size * 2', name, table: 'stops' });
const layout = (xColumn: string, yColumn: string): BuiltinAnalysisDecl => ({ builtin: 'layout', algo: 'layered', table: 'stops', edges: 'legs', from: 'from', to: 'to', xColumn, yColumn });
const code = (names: readonly string[], kind: 'transform' | 'test' = 'transform') => defineAnalysis<unknown, ColumnsOutput>({
  id: 'K',
  kind,
  produces: 'columns',
  inputs: [],
  build: () => flowChart<Record<string, unknown>>('answer', (scope) => { for (const name of names) scope.$setValue(name, [7, 7, 7]); }, 'answer').build(),
  toRunInput: () => ({}),
  readOutput: () => ({ ok: true, output: { as: 'columns', table: 'stops', columns: Object.fromEntries(names.map((name) => [name, { type: 'int' }])) } }),
  ...(kind === 'test' ? { test: { statistic: 'z', pValue: () => 0.01 } } : {}),
});

/**
 * A session that has read the columns of `stops`, `zone` among them, or not even that (`hasRead`). From then on the engine says
 * that `zone` is there where `has()` does, and nothing at all where that is `undefined`.
 */
async function session(has: (s: InteractionSession | undefined) => boolean | undefined, hasRead = true): Promise<InteractionSession> {
  let s: InteractionSession | undefined;
  let reads = hasRead;
  const provider = memoryProvider([...STOPS], { tableName: 'stops' });
  const columns = provider.columns.bind(provider);
  provider.columns = async (name) => {
    const [now, there] = [await columns(name), reads || has(s)];
    if (there === undefined) return reject('memory', 'columns', 'backend-busy', 'the engine is busy');
    return there || !Array.isArray(now) ? now : now.filter((one) => one.name !== 'zone');
  };
  const data = { stops: { rows: STOPS, key: 'id' }, legs: { rows: LEGS, key: 'id' } };
  const relations = ['from', 'to'].map((column) => ({ from: { table: 'legs', column }, to: { table: 'stops', column: 'id' } }));
  s = buildDashboard({ data, relations, actors: {}, defaultTable: 'stops' }, { analyses: allCalculations, providers: { stops: provider } }).createSession();
  if (hasRead) await s.overview();
  reads = false;
  return s;
}
type Made = Awaited<ReturnType<InteractionSession['declareAnalysis']>>;
const said = ({ commit }: Made): readonly string[] | undefined => (commit?.value as AnalysisAct | undefined)?.lands;
const askedFirst = (s: InteractionSession, id: string, act: Parameters<InteractionSession['declareAnalysis']>[1]) =>
  refusalNow(s, async (on) => { const { commit, gap } = await on.declareAnalysis(id, act); return { ok: commit !== undefined, gap }; });

describe('a table that has lost a column of its own since the session read it', () => {
  it('takes one of that name, and the commit says so', async () => {
    const s = await session(() => false);
    const made = await s.declareAnalysis('K', { def: code(['zone', 'up']), cause: by('user') });
    expect([made.materialized, said(made), made.gap]).toEqual([['zone', 'up'], ['zone', 'up'], undefined]);
  });
  it('and it is then a person’s: an agent’s act is asked about it, before its run and after it', async () => {
    const s = await session(() => false);
    expect((await s.declareAnalysis('P', { def: formula('zone'), cause: by('user') })).materialized).toEqual(['zone']);
    for (const def of [code(['zone', 'up']), layout('zone', 'up')]) {
      const act = { def, cause: by('agent') };
      const kept = 'analysis "K" would land column "zone" on table "stops", which analysis "P" holds, which a user\'s act declared (commit s1)';
      expect((await askedFirst(s, 'K', act))?.gap?.detail ?? kept).toContain(kept); // of code nobody can tell before its run
      expect((await s.declareAnalysis('K', act)).gap?.detail).toContain(kept);
    }
    expect(s.log.records).toHaveLength(1);
  });
});

describe('a table that loses it while the act lands', () => {
  it('does not take it: nobody was asked about that name, and the commit does not say it', async () => {
    const s = await session((it) => it!.log.records.length === 0);
    const made = await s.declareAnalysis('K', { def: code(['zone', 'up']), cause: by('agent') });
    expect([made.materialized, said(made)]).toEqual([['up'], ['up']]);
    expect(s.gaps().map(({ detail }) => detail)).toEqual(['analysis "K" would write column "zone" over the declared source column "zone" of table "stops" — a computed column may not take a source column\'s name']);
  });
  it('nor one of a test, whose engine did not say its columns before and does now', async () => {
    const s = await session((it) => (it!.log.records.length === 0 ? undefined : false));
    const made = await s.declareAnalysis('K', { def: code(['zone'], 'test'), cause: by('user') });
    expect([made.hypothesis?.pValue, made.materialized, said(made)]).toEqual([0.01, [], []]);
    expect(s.gaps().map(({ detail }) => detail)).toEqual(['analysis "K" produced columns, but table "stops" could not say which columns are its own: the engine is busy']);
  });
});

describe('an act that is only asked about, while the engine does not answer', () => {
  it('is judged on the names that the list on record leaves it', async () => {
    let answers: boolean | undefined = false;
    const s = await session(() => answers);
    await s.declareAnalysis('P', { def: formula('up'), cause: by('user') });
    await s.declareAnalysis('Q', { def: formula('zone'), cause: by('user') });
    answers = undefined;
    expect((await askedFirst(s, 'K', { def: layout('zone', 'up'), cause: by('agent') }))?.gap?.detail).toContain('would land column "up" on table "stops", which analysis "P" holds');
    expect(await askedFirst(s, 'K', { def: layout('zone', 'free'), cause: by('agent') })).toBeUndefined();
    // where the list leaves it none, the table may leave it these by the time that it lands. An agent's act is asked about all of them
    expect(await askedFirst(s, 'K', { def: layout('id', 'size'), cause: by('agent') })).toBeUndefined();
    expect((await askedFirst(s, 'K', { def: layout('zone', 'size'), cause: by('agent') }))?.gap?.detail).toContain('would land column "zone" on table "stops", which analysis "Q" holds');
  });
  it('and on all of them where there is no such list', async () => {
    const s = await session(() => undefined, false);
    expect(await askedFirst(s, 'K', { def: layout('zone', 'size'), cause: by('agent') })).toBeUndefined();
  });
});

/** Until 11.7.0 no commit said which columns its code made. So a replay works them out, and it asks the engine as well. */
describe('a step of code whose commit does not name its columns, opened', () => {
  const opened = async (s: InteractionSession): Promise<{ readonly column: (name: string) => Promise<unknown>; readonly details: readonly string[] }> => {
    const saved = await session(() => true);
    await saved.declareAnalysis('K', { def: code(['zone', 'up']), cause: by('user') });
    const log = saved.log.records.map((one) => { const { lands: _, ...act } = one.value as AnalysisAct; return { ...one, value: act }; });
    s.registerAnalysis('K', code(['zone', 'up']));
    expect(await s.replay(JSON.stringify(log))).toMatchObject({ ok: true, landed: 1 });
    const column = async (name: string): Promise<unknown> => { const rows = await s.viewQuery({ table: 'stops', columns: [name], limit: 1 }); return rows.ok ? rows.rows[0]![name] : 'nothing'; };
    return { column, details: s.gaps().map(({ detail }) => detail) };
  };

  it('does not lose one without a word where the engine fails to answer once, whenever that is', async () => {
    const seen: unknown[] = [];
    for (const fails of [1, 2, 3, 4]) {
      let asked = 0;
      const s = await session(() => (++asked === fails ? undefined : true), false);
      const { column, details } = await opened(s);
      asked = 9;
      const lost = await column('up') === 'nothing';
      expect([fails, lost]).toEqual([fails, details.some((one) => one.includes('the engine is busy'))]);
      expect((await s.declareAnalysis('A', { def: formula('up'), cause: by('agent') })).commit).toBeUndefined();
      seen.push(lost);
    }
    expect(new Set(seen)).toEqual(new Set([true, false]));
  });
  it('is not given one that the table had itself when the session read it, and a gap says so', async () => {
    const { column, details } = await opened(await session(() => false));
    expect([await column('up'), await column('zone'), details]).toEqual([7, 1, [expect.stringContaining('would write column "zone" over the declared source column "zone"')]]);
  });
});
