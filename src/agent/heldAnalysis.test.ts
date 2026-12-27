/**
 * A YES TO RUN AN ANALYSIS IS FOR THE ONE THAT STOOD UNDER ITS NAME when the call was prepared.
 *
 * | registered meanwhile, under the same name    | `stale()` | a land with a yes          | a land without one |
 * |----------------------------------------------|-----------|----------------------------|--------------------|
 * | nothing                                      | false     | lands                      | lands              |
 * | another analysis                             | true      | refused, and nothing lands | runs the new one   |
 * | one where there was none                     | true      | refused, and nothing lands | runs the new one   |
 * | the same record, or the same module, again   | false     | lands                      | lands              |
 * | another one, and then the first one again    | false     | lands                      | lands              |
 * | code made anew, or a raw def again           | true      | refused: nobody can tell   | runs the new one   |
 */
import { describe, expect, it } from 'vitest';
import { flowChart } from 'footprintjs';
import { defineAnalysis } from '../analysis/index.js';
import { buildDashboard, type AnalysisSlot, type DashboardDef } from '../def/index.js';
import type { InteractionSession } from '../session/index.js';
import { showAnalysis } from '../session/shownAnalysis.js';
import { vizAsTools, type VizPrepared } from './index.js';

type Ready = Extract<VizPrepared, { status: 'ready' }>;
const KIM = { approval: { by: 'user', approver: 'Kim' } } as const;
const RUN = { verb: 'analyze', analysisId: 'more' };

const times = (by: number): AnalysisSlot => ({ builtin: 'formula', table: 'sales', name: 'more', expression: `cups * ${by}` });
/** Written in code, so no record says what it does: as a raw def, and as the module that is made of one. */
const raw = (): Parameters<typeof defineAnalysis>[0] => ({
  id: 'more', kind: 'transform', produces: 'columns', inputs: [],
  build: () => flowChart('count', (scope) => scope.$setValue('more', scope.$getArgs<{ given: number[] }>().given), 'count').build(),
  toRunInput: (rows: readonly object[]) => ({ given: rows.map((_, at) => at) }),
  readOutput: () => ({ ok: true, output: { as: 'columns', table: 'sales', columns: { more: { type: 'float' } } } }),
});
const coded = (): AnalysisSlot => defineAnalysis(raw()) as AnalysisSlot;

const SALES: DashboardDef = { data: { sales: { rows: [{ id: 'a', cups: 3 }, { id: 'b', cups: 5 }], key: 'id' } }, defaultTable: 'sales', actors: {} };
function session(slot: AnalysisSlot | null = times(2)): InteractionSession {
  const made = buildDashboard(SALES).createSession();
  if (slot) made.registerAnalysis('more', slot);
  return made;
}
async function held(on: InteractionSession, act: object = RUN, options?: Parameters<typeof vizAsTools>[1], tool = 'viz.dispatch'): Promise<Ready> {
  const prepared = await vizAsTools(on, options).prepare(tool, act);
  if (prepared.status !== 'ready') throw new Error(JSON.stringify(prepared));
  return prepared;
}
/** Who said yes to what, as the log has it. */
const ran = (on: InteractionSession) => on.commits('anywhere').map(({ approval, value }) => [approval?.approver, /cups \* \d+/.exec(JSON.stringify(value))?.[0]]);

describe('another analysis under the name', () => {
  it.each(['agent', 'user'] as const)('is not what the person said yes to, in a call of the kind %s', async (as) => {
    const on = session();
    const call = await held(on, RUN, { as });
    expect(call.stale!()).toBe(false);
    on.registerAnalysis('more', times(200));
    expect(call.stale!()).toBe(true);
    const answer = await call.land(KIM);
    expect(answer).toMatchObject({ ok: false });
    expect(JSON.stringify(answer)).toContain('analysis \\"more\\" was registered after this call was prepared and is not known to be the one that was shown');
    expect([on.commits('anywhere'), on.gaps().map(({ code, op, target }) => [code, op, target])]).toEqual([[], [['guard-failed', 'analyze', 'more']]]);
  });

  it('is told as a move where the session moved as well', async () => {
    const on = session();
    const call = await held(on);
    on.registerAnalysis('more', times(200));
    await on.dispatch({ verb: 'annotate', target: 'view:x', note: 'a note', cause: { requestedBy: 'user', computedBy: 'user' } } as never);
    expect(await call.land(KIM)).toMatchObject({ ok: false, reason: 'POSITION_MOVED' });
  });

  it('can still be declined, as nothing of the call landed', async () => {
    const on = session();
    const call = await held(on);
    on.registerAnalysis('more', times(200));
    await call.land(KIM);
    expect(call.decline!({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
  });

  it('is not what the person said yes to where nothing stood before', async () => {
    const on = session(null);
    const call = await held(on);
    on.registerAnalysis('more', times(2));
    expect([call.stale!(), (await call.land(KIM))['ok'], ran(on)]).toEqual([true, false, []]);
  });

  it('runs when nobody said yes, as it always did', async () => {
    const on = session();
    const call = await held(on);
    on.registerAnalysis('more', times(200));
    expect(await call.land()).toMatchObject({ ok: true });
    expect(ran(on)).toEqual([[undefined, 'cups * 200']]);
  });

  it('is found by the act that was prepared, also while a person has just begun to declare it', async () => {
    const on = session();
    const call = await held(on);
    const begun = on.declareAnalysis('more', { def: times(200), as: 'user' }); // it stands there from now on, and its commit comes later
    expect([on.commits('anywhere').length, call.stale!()]).toEqual([0, true]);
    const answer = await call.land(KIM);
    await begun;
    expect([answer['ok'], ran(on)]).toEqual([false, [[undefined, 'cups * 200']]]);
  });
});

describe('the same analysis under the name', () => {
  it('lands with the yes when a page registers its record again', async () => {
    const on = session();
    const call = await held(on);
    on.registerAnalysis('more', times(2));
    expect(call.stale!()).toBe(false);
    expect(await call.land(KIM)).toMatchObject({ ok: true });
    expect(ran(on)).toEqual([['Kim', 'cups * 2']]);
  });

  it('lands with the yes when the first one is back again', async () => {
    const on = session();
    const call = await held(on);
    on.registerAnalysis('more', times(200));
    on.registerAnalysis('more', times(2));
    expect(call.stale!()).toBe(false);
    expect(await call.land(KIM)).toMatchObject({ ok: true });
    expect(ran(on)).toEqual([['Kim', 'cups * 2']]);
  });

  const [kept, plain] = [coded(), raw() as AnalysisSlot];
  it.each([
    ['is the very same module, where it is code', kept, kept, true],
    ['is not known to be code that looks alike', kept, coded(), false],
    ['is not known to be a raw def, as each time it is registered makes another module of it', plain, plain, false],
  ])('%s', async (_, first, again, lands) => {
    const on = session(first);
    const call = await held(on);
    on.registerAnalysis('more', again);
    expect(call.stale!()).toBe(!lands);
    expect((await call.land(KIM))['ok']).toBe(lands);
    expect(on.commits('anywhere').map(({ approval }) => approval?.approver)).toEqual(lands ? ['Kim'] : []);
  });

  it('can be the one of the dashboard itself, registered over', async () => {
    const on = buildDashboard({ ...SALES, analyses: { more: times(2) as never } }).createSession();
    const [same, other] = [await held(on), await held(on)];
    on.registerAnalysis('more', times(2));
    expect(await same.land(KIM)).toMatchObject({ ok: true });
    on.registerAnalysis('more', times(200));
    expect([other.stale!(), (await other.land(KIM))['ok'], ran(on)]).toEqual([true, false, [['Kim', 'cups * 2']]]);
  });
});

describe('the tool that declares one', () => {
  it('runs by its name too, when it brings none', async () => {
    const on = session();
    const call = await held(on, { analysisId: 'more' }, {}, 'viz.declare_analysis');
    on.registerAnalysis('more', times(200));
    expect([call.stale!(), (await call.land(KIM))['ok'], ran(on)]).toEqual([true, false, []]);
  });

  it('shows what it brings, so nothing under the name makes the call stale', async () => {
    const on = session(null);
    const call = await held(on, { analysisId: 'more', def: times(2) }, {}, 'viz.declare_analysis');
    on.registerAnalysis('more', times(2));
    expect(call.stale!()).toBe(false);
    expect(await call.land(KIM)).toMatchObject({ ok: true });
    expect(ran(on)).toEqual([['Kim', 'cups * 2']]);
  });
});

describe('a host that wraps dispatch', () => {
  const later = () => new Promise<void>((done) => setTimeout(done));
  it.each<[string, (inner: InteractionSession) => InteractionSession['dispatch']]>([
    ['with a copy of the act', (inner) => (act, options) => inner.dispatch({ ...act }, options)],
    ['with a copy of the options', (inner) => (act, options) => inner.dispatch(act, { ...options })],
    ['after a wait', (inner) => async (act, options) => (await later(), inner.dispatch(act, options))],
  ])('cannot turn the yes to another analysis, %s', async (_, wrap) => {
    const on = session();
    const dispatch = wrap(on);
    const call = await held(new Proxy(on, { get: (target, key) => (key === 'dispatch' ? dispatch : Reflect.get(target, key, target)) }));
    const landing = (on.registerAnalysis('more', times(200)), call.land(KIM));
    expect([(await landing)['ok'], ran(on)]).toEqual([false, []]);
  });
});

describe('a session that the library did not build', () => {
  it('lands the call as before', async () => {
    const on = session();
    const other = new Proxy(on, { has: (target, key) => key !== showAnalysis && key in target });
    const call = await held(other);
    on.registerAnalysis('more', times(200));
    expect(call.stale!()).toBe(false);
    expect(await call.land()).toMatchObject({ ok: true });
  });
});
