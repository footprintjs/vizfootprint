/**
 * A NAME STAYS WITH THE ACT OF THE PATH THAT LANDED IT LAST: also where its values are gone
 * since, and in a session whose own code computes something else than the code that ran.
 */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import type { ColumnsOutput, TableOutput } from '../../analysis/index.js';
import { allCalculations, correlationAnalysis, defineAnalysis } from '../../calculations/index.js';
import { memoryProvider } from '../../data/index.js';
import { buildDashboard, buildDashboardAsync, type AnalysisSlot } from '../../def/index.js';
import type { SourceAdapter } from '../../source/index.js';
import type { InteractionSession } from '../index.js';
import { actOf, agentTakes, by, code, column, cut, declares, last, notes, opened, record, RIDES, runs, session, times, type Act, type Has } from './acts.fixture.js';

describe('a table that an agent cuts again', () => {
  const personsColumn = (slot: AnalysisSlot) => async () => {
    const s = session();
    await declares('agent', cut('total'), 'T')(s);
    await declares('user', slot, 'P', 'per_ride')(s);
    expect(await column(s, 'z', 'per_ride')).toEqual(times(2));
    return s;
  };
  const slots: readonly [string, AnalysisSlot][] = [['a record', record(2, 'z', 'per_ride', 'total')], ['code', code(2, 'z', 'per_ride', 'total')]];
  it.each(slots)('does not get a measure of the name of a column that a person computed on it, by %s', async (_, slot) => {
    const s = await personsColumn(slot)();
    const { commit, gap } = await s.declareAnalysis('T', { def: cut('z'), cause: by('agent') });
    expect([commit, gap?.detail]).toEqual([undefined, expect.stringContaining('would land column "z" on table "per_ride", which analysis "P" holds, which a user\'s act declared')]);
    expect(await column(s, 'z', 'per_ride')).toEqual(times(2));
    // a person may cut it like that, and it is their own column then
    expect((await s.declareAnalysis('mine', { def: cut('z'), cause: by('user') })).commit!.value).toMatchObject({ supersedes: [{ kind: 'table', name: 'per_ride', heldBy: 'T' }] });
  });
  it.each(slots)('has not that column any more, and yet an agent does not get its name: %s', async (_, slot) => {
    const s = await personsColumn(slot)();
    await declares('agent', cut('total'), 'T')(s);
    expect(await column(s, 'z', 'per_ride')).toBe('nothing');
    for (const one of [s, await opened(s.log.records, { P: slot })]) expect(await agentTakes(one, 'other', 'z', 'per_ride', 'total')).toBe(false);
    await runs('user', 'P')(await opened(s.log.records, { P: slot }));
  });
  it('nor does it get a measure of the name that a declaration in force is to write there', async () => {
    const s = session({ P: record(2, 'z', 'per_ride', 'total') });
    expect((await s.declareAnalysis('T', { def: cut('z'), cause: by('agent') })).gap?.detail).toContain('which analysis "P" is declared to write');
  });
  it('takes an agent’s column with it, and says that of the table, once', async () => {
    const s = session();
    await declares('agent', cut('total'), 'T')(s);
    await declares('agent', record(2, 'z', 'per_ride', 'total'), 'A', 'per_ride')(s);
    await declares('user', cut('z'), 'mine')(s);
    expect(actOf(s).supersedes).toEqual([{ kind: 'table', name: 'per_ride', table: 'per_ride', heldBy: 'T' }]);
    await runs('user', 'mine')(s);
    expect(actOf(s).supersedes).toBeUndefined();
    expect(await column(await opened(s.log.records), 'z', 'per_ride')).toEqual(times(1));
  });
  it.each<[string, Has]>([['a person cut', {}], ['the definition declares', { T: cut('z') }]])('and not a measure that it had, of a table that %s', async (_, has) => {
    const s = session(has);
    await (Object.keys(has).length === 0 ? declares('user', cut('z'), 'T') : runs('user', 'T'))(s);
    expect(await column(s, 'z', 'per_ride')).toEqual(times(1));
    await declares('user', cut('total'), 'T')(s);
    expect(await column(s, 'z', 'per_ride')).toBe('nothing');
    for (const one of [s, await opened(s.log.records), await opened(s.log.records, has)]) {
      expect(await agentTakes(one, 'other', 'z', 'per_ride', 'total')).toBe(false);
      expect(await agentTakes(one, 'other', 'free', 'per_ride', 'total')).toBe(true);
    }
  });
  it('and a name that reads like a column that went with it is refused where that was a person’s, and not where it was an agent’s', async () => {
    for (const who of ['user', 'agent'] as const) {
      const s = session();
      await declares('agent', cut('total'), 'T')(s);
      await declares(who, record(2, 'Score', 'per_ride', 'total'), 'P', 'per_ride')(s);
      const takes = (one: InteractionSession, name: string, id = 'other') => agentTakes(one, id, name, 'per_ride', 'total');
      expect(await takes(s, 'score')).toBe(false); // it is there
      await declares('agent', cut('total'), 'T')(s);
      for (const one of [s, await opened(s.log.records)]) {
        expect(await takes(one, 'score')).toBe(who === 'agent');
        if (who === 'user') continue;
        await declares('agent', cut('total'), 'T')(one);
        expect(await takes(one, 'Score')).toBe(true);
        expect(actOf(one).supersedes).toBeUndefined(); // there was nothing to take
      }
    }
  });
});

describe('a step says that it took a name only where it has something to land under it', () => {
  /** Code that answers with the columns `y` and `z` of a table, and has the values of these. */
  const answers = (table: string, has: readonly string[]) => defineAnalysis<unknown, ColumnsOutput>({
    id: 'K',
    kind: 'transform',
    produces: 'columns',
    inputs: [],
    build: () => flowChart<Record<string, unknown>>('answer', (scope) => { for (const name of has) scope.$setValue(name, [7, 7, 7]); }, 'answer').build(),
    toRunInput: () => ({}),
    readOutput: () => ({ ok: true, output: { as: 'columns', table, columns: { y: { type: 'int' }, z: { type: 'int' } } } }),
  });
  it.each<[string, Act, string, readonly string[], number]>([
    ['the table has that column of its own', declares('agent', cut('z'), 'A'), 'per_ride', ['y', 'z'], 1],
    ['it has no values for it', declares('agent', record(2), 'A'), 'rides', ['y'], 2],
  ])('not where %s', async (_, first, table, has, n) => {
    const s = session();
    await first(s);
    const slot = answers(table, has);
    await declares('user', slot, 'K', table)(s);
    expect(actOf(s)).toEqual({ id: 'K', table, lands: ['y'] });
    expect([await column(s, 'z', table), await column(s, 'y', table)]).toEqual([times(n), [7, 7, 7]]);
    const again = await opened(s.log.records, { K: slot });
    expect([await column(again, 'z', table), await column(again, 'y', table)]).toEqual([times(n), [7, 7, 7]]);
  });
});

it('a refresh of the table drops a column, and an agent does not get its name', async () => {
  const now = { version: 'v1' };
  const adapter: SourceAdapter = { via: 'http', open: async () => ({ capabilities: { live: false, pushdown: false }, snapshot: async () => ({ rows: [...RIDES], version: now.version, retrievedAt: 'now' }), close: async () => {} }) };
  const dashboard = await buildDashboardAsync({ data: { rides: { source: { format: 'rows', via: 'http', at: 'https://example.test/rides' }, key: 'id' } }, defaultTable: 'rides', actors: {} }, { analyses: allCalculations, sources: [adapter] });
  const s = dashboard.createSession();
  await declares('user', code(2))(s);
  now.version = 'v2';
  expect(await dashboard.refresh(['rides'])).toMatchObject({ tables: { rides: { changed: true } } });
  expect(await column(s)).toBe('nothing');
  expect(await agentTakes(s, 'other')).toBe(false);
  await runs('user')(s);
  expect(await column(s)).toEqual(times(2));
});

describe('while the engine is still writing it', () => {
  /** A session whose engine holds its writes back until it is let go, or refuses them. */
  function slow() {
    const inner = memoryProvider(RIDES.map((row) => ({ ...row })), { tableName: 'rides' });
    let gate: Promise<unknown> = Promise.resolve();
    const provider = new Proxy(inner, {
      get: (target, key) => {
        const own = Reflect.get(target, key, target) as unknown;
        if (key !== 'materializeColumn') return typeof own === 'function' ? own.bind(target) : own;
        return async (...given: unknown[]) => (await gate) ?? (own as (...a: unknown[]) => unknown).apply(target, given);
      },
    });
    const s = buildDashboard({ data: { rides: { rows: RIDES, key: 'id' } }, actors: { sheet: { actor: 'user' } }, defaultTable: 'rides' }, { analyses: allCalculations, providers: { rides: provider } }).createSession();
    const holds = () => { let go!: (answer?: unknown) => void; gate = new Promise((done) => { go = done; }); return go; };
    return { s, holds };
  }
  const settled = () => new Promise((done) => { setTimeout(done, 5); });
  const refusal = { rejected: true, ok: false, reason: 'backend-busy', engine: 'memory', op: 'materializeColumn', detail: 'busy' };

  it('it is held on the path of that act, and on no other', async () => {
    for (const [first, second] of [['agent', 'user'], ['user', 'agent']] as const) {
      const { s, holds } = slow();
      await notes(s);
      s.newPathAt(last(s).id, 'side');
      s.switchPath('main', 'user');
      const go = holds();
      const one = s.declareAnalysis('K', { def: code(2), cause: by(first) });
      await settled();
      s.switchPath('side', 'user');
      const other = s.declareAnalysis('P', { def: record(5), cause: by(second) });
      await settled();
      go();
      expect((await one).materialized).toEqual(['z']);
      expect((await other).commit!.value).toEqual({ id: 'P', table: 'rides', def: { ...record(5), id: 'P' }, ...(second === 'agent' ? { declaredBy: 'agent' } : {}) });
      expect(await column(await opened(s.log.records, { K: code(2) }))).toEqual(times(5));
    }
  });
  it('the act before holds it too, for the write may fail, and then it holds it alone', async () => {
    const { s, holds } = slow();
    await declares('agent', record(2), 'A')(s);
    await declares('user', code(3), 'P')(s);
    const go = holds();
    const ran = s.declareAnalysis('A', { cause: by('user') }); // the agent's, over the person's
    await settled();
    expect((await s.declareAnalysis('other', { def: record(9), cause: by('agent') })).gap?.detail).toContain('which analysis "P" holds');
    go(refusal);
    expect((await ran).gap).toBeDefined();
    expect(await agentTakes(s, 'other')).toBe(false);
    expect(await column(s)).toEqual(times(3));
  });
  it('and so where both are of one analysis: a person brings an agent’s step over to where their own landed it', async () => {
    const { s, holds } = slow();
    await notes(s);
    const start = last(s).id;
    await declares('agent', record(2))(s);
    const agents = last(s).id;
    s.newPathAt(start, 'mine');
    await declares('user', record(3))(s);
    const go = holds();
    const brought = s.bringOver(agents, { as: 'user' });
    await settled();
    expect(actOf(s)).toMatchObject({ def: record(2), declaredBy: 'agent' });
    expect((await s.declareAnalysis('other', { def: record(9), cause: by('agent') })).gap?.detail).toContain('which analysis "K" holds, which a user\'s act declared');
    go();
    expect(await brought).toMatchObject({ ok: true });
    expect(await column(s)).toEqual(times(2));
    s.registerAnalysis('K', code(1, 'free')); // the record of the person's reserves the column as long as it is in force
    expect(await agentTakes(s, 'other')).toBe(true);
  });
});

describe('a session that has something else under the id than the code that ran there', () => {
  /** Code that computes both columns. */
  const both = defineAnalysis<unknown, ColumnsOutput>({
    id: 'K',
    kind: 'transform',
    produces: 'columns',
    inputs: [],
    build: () => flowChart<Record<string, unknown>>('answer', (scope) => { scope.$setValue('y', [7, 7, 7]); scope.$setValue('z', [8, 8, 8]); }, 'answer').build(),
    toRunInput: () => ({}),
    readOutput: () => ({ ok: true, output: { as: 'columns', table: 'rides', columns: { y: { type: 'int' }, z: { type: 'int' } } } }),
  });
  const other = (words: string) => [{ code: 'guard-failed', op: 'replay', detail: expect.stringContaining(words) as unknown as string }];
  const otherCode = other('says that it computed column "z" on table "rides", but re-running it computes none of that name');
  it.each<[string, AnalysisSlot, unknown, readonly unknown[]]>([
    ['code that computes that column and another one', both, [8, 8, 8], []],
    ['code that computes another one', code(5, 'y'), 'nothing', otherCode],
    ['a record that computes another one', record(5, 'y'), 'nothing', otherCode],
    ['a record that cuts a table', cut('total'), 'nothing', other('a table no declaration on the commit could cut')],
    ['a statistic', { builtin: 'correlation', x: 'm', y: 'y' }, 'nothing', otherCode],
  ])('lands only what the commit names: %s', async (_, has, z, gaps) => {
    const s = session();
    await declares('user', code(3, 'y'), 'P')(s);
    await declares('agent', record(2), 'older')(s);
    await declares('agent', code(4))(s);
    const again = await opened(s.log.records, { P: code(3, 'y'), K: has });
    expect(again.gaps()).toMatchObject(gaps);
    // the older column of that name does not stand in for it, and the person's other column is as it was
    expect([await column(again), await column(again, 'y'), again.tablesAt()]).toEqual([z, times(3), ['rides']]);
    expect(await agentTakes(again, 'other', 'y')).toBe(false);
  });
  it.each<[string, AnalysisSlot]>([['the code that the agent brought there after', code(3, 'y')], ['another record', record(5, 'y')]])('and what an agent made there is an agent’s: %s', async (_, has) => {
    const s = session();
    await declares('agent', record(2))(s);
    await declares('agent', code(3, 'y'))(s);
    for (const registered of [false, true]) {
      const again = session(registered ? {} : { K: has });
      if (registered) again.registerAnalysis('K', has);
      expect(await again.replay(s.log.records)).toMatchObject({ ok: true });
      expect(await agentTakes(again, 'other')).toBe(true);
      expect(actOf(again).supersedes).toEqual([{ kind: 'column', name: 'z', table: 'rides', heldBy: 'K' }]);
    }
  });
  it('makes nothing of a step whose commit names nothing', async () => {
    const s = session();
    await declares('user', record(3, 'y'), 'P')(s);
    await declares('user', correlationAnalysis({ x: 'm', y: 'y' }))(s);
    expect(actOf(s).lands).toEqual([]);
    for (const has of [record(5), code(5), cut('total')]) {
      const again = await opened(s.log.records, { K: has });
      expect([await column(again), again.tablesAt(), again.gaps()]).toEqual(['nothing', ['rides'], []]);
    }
  });
  it('leaves a declared table empty that code filled, where a record is under that id now', async () => {
    const fill = defineAnalysis<unknown, TableOutput>({
      id: 'fill',
      kind: 'transform',
      produces: 'table',
      inputs: [],
      build: () => flowChart<Record<string, unknown>>('answer', (scope) => scope.$setValue('done', true), 'answer').build(),
      toRunInput: () => ({}),
      readOutput: () => ({ ok: true, output: { as: 'table', name: 'made', schema: { id: 'string' }, rows: [{ id: 'a' }] } }),
    });
    const make = () => buildDashboard({ data: { rides: { rows: RIDES, key: 'id' }, made: { filledBy: 'fill', key: 'id', columns: { id: {} } } }, actors: {}, defaultTable: 'rides', analyses: { fill } }, { analyses: allCalculations }).createSession();
    const s = make();
    await runs('user', 'fill')(s);
    expect(await column(s, 'id', 'made')).toEqual(['a']);
    for (const [slot, id, gaps] of [[fill, ['a'], []], [record(5), 'nothing', other('says that it computed table "made"')], [cut('total'), 'nothing', other('says that it computed table "made"')]] as const) {
      const again = make();
      again.registerAnalysis('fill', slot);
      expect(await again.replay(s.log.records)).toMatchObject({ ok: true });
      expect([await column(again, 'id', 'made'), await column(again)]).toEqual([id, 'nothing']);
      expect(again.gaps()).toMatchObject(gaps);
    }
  });
});
