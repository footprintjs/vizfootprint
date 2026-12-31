/**
 * A YES TO ADOPT A PATH IS FOR THE STEPS THAT THE PATH HAD when the call was prepared, in their order.
 *
 * | meanwhile, with the session back where it stood | `stale()` | a land with a yes          | a land without one |
 * |-------------------------------------------------|-----------|----------------------------|--------------------|
 * | nothing                                         | false     | lands                      | lands              |
 * | another path got the name                       | true      | refused, and nothing lands | adopts that one    |
 * | it got a step more, or lost one                 | true      | refused, and nothing lands | adopts what it has |
 * | the name is gone, or is there only now          | true      | refused, and nothing lands | as it is now       |
 * | it was hidden, or renamed and named back        | false     | lands                      | lands              |
 *
 * Each of these holds through a port that pages path events too: that one reads its arguments again at the land.
 *
 * With a yes, what lands is always the first of these steps: the adopt stops at one that stays behind, for whatever reason.
 * Without one, it goes on after such a step, as always.
 */
import { describe, expect, it } from 'vitest';
import { flowChart } from 'footprintjs';
import { allCalculations, defineAnalysis } from '../calculations/index.js';
import { memoryProvider, type DataProvider } from '../data/index.js';
import { buildDashboard, type AnalysisSlot, type DashboardDef } from '../def/index.js';
import type { InteractionSession } from '../session/index.js';
import { showPath } from '../session/shownPath.js';
import { vizAsTools, type VizPrepared } from './index.js';

type Ready = Extract<VizPrepared, { status: 'ready' }>;
const KIM = { approval: { by: 'user', approver: 'Kim' } } as const;

const DEF: DashboardDef = {
  data: { sales: { rows: [{ id: 'a', day: 'Mon', cups: 1, cakes: 3 }, { id: 'b', day: 'Tue', cups: 2, cakes: 1 }, { id: 'c', day: 'Wed', cups: 3, cakes: 2 }], key: 'id' } },
  defaultTable: 'sales',
  actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' } },
  encodings: ['bars', 'dots'].map((viewId) => ({ viewId, chartKind: 'bar', channels: ['x'], initial: { x: 'day' } })),
};
const click = (on: InteractionSession, viewId: string, value: string) => on.dispatch({ verb: 'select', viewId, field: 'day', value, cause: { requestedBy: 'user', computedBy: 'user' } });

/** Two paths beside the one that the person is on: `side` picked Tue, and `third` picked Wed. */
async function session(): Promise<InteractionSession> {
  const on = buildDashboard(DEF).createSession();
  await click(on, 'bars', 'Mon');
  for (const [name, day] of [['side', 'Tue'], ['third', 'Wed']] as const) {
    on.newPathAt('s1', name);
    await click(on, 'dots', day);
  }
  on.switchPath('main');
  return on;
}

const PORTS: [string, (on: InteractionSession) => Parameters<typeof vizAsTools>[1]][] = [
  ['a plain port', () => ({})],
  ['a port that pages path events', (on) => {
    const grant = Object.freeze({ session: on, reader: 'reader', revision: on.revision, overviewPartSizes: true, pathEvents: true } as const);
    return { overviewMaxBytes: 1_000_000, pathEventPaging: true, readPosition: () => grant };
  }],
];

/** What the call landed: who said yes to it, and what it picked. */
const adopted = (on: InteractionSession) => on.commits('anywhere').filter(({ cause }) => cause.requestedBy === 'agent').map(({ approval, viewId, value }) => [approval?.approver, viewId, value]);

describe.each(PORTS)('through %s', (_, options) => {
  async function held(name = 'side') {
    const on = await session();
    const call = await vizAsTools(on, options(on)).prepare('viz.paths', { action: 'adopt', name });
    if (call.status !== 'ready') throw new Error(JSON.stringify(call));
    return { on, call: call as Ready };
  }

  it('lands when nothing happened', async () => {
    const { on, call } = await held();
    expect(call.stale!()).toBe(false);
    expect(await call.land(KIM)).toMatchObject({ ok: true, applied: 1 });
    expect(adopted(on)).toEqual([['Kim', 'dots', 'Tue']]);
    expect(call.stale!()).toBe(true); // it moved the session itself
  });

  /** Everything here leaves the session standing where it stood. */
  const CHANGES: [string, (on: InteractionSession) => unknown, unknown[]][] = [
    ['another path that got its name', (on) => (on.renamePath('side', 'old'), on.renamePath('third', 'side')), [[undefined, 'dots', 'Wed']]],
    ['a step that a person added to it', async (on) => { on.switchPath('side'); await click(on, 'bars', 'Wed'); on.switchPath('main'); }, [[undefined, 'dots', 'Tue'], [undefined, 'bars', 'Wed']]],
    ['a step that a person took away', (on) => (on.switchPath('side'), on.discardFromHere({ at: 's1' }), on.switchPath('main')), []],
    ['a name that is gone', (on) => on.renamePath('side', 'old'), []],
  ];
  it.each(CHANGES)('refuses the yes for %s, and lands it without one as always', async (_what, change, without) => {
    const [first, second] = [await held(), await held()];
    for (const { on, call } of [first, second]) {
      const stood = on.cursor();
      await change(on);
      expect([on.cursor() === stood, call.stale!()]).toEqual([true, true]);
    }
    const answer = await first.call.land(KIM);
    expect(answer).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'adoptPath', target: 'side' } });
    expect([JSON.stringify(answer).includes('does not have the steps it had when this call was prepared'), adopted(first.on)]).toEqual([true, []]);
    expect(first.call.decline!({ by: 'user' })).toMatchObject({ reason: 'DECLINED' }); // nothing of it landed
    await second.call.land();
    expect(adopted(second.on)).toEqual(without);
  });

  it('is refused at prepare for a path that is not there: a path of that name later changes nothing', async () => {
    const on = await session();
    const call = await vizAsTools(on, options(on)).prepare('viz.paths', { action: 'adopt', name: 'new' });
    on.renamePath('side', 'new');
    expect(call).toMatchObject({ status: 'refused', result: { ok: false, gap: { code: 'guard-failed', op: 'adoptPath' } } });
    expect(adopted(on)).toEqual([]);
  });

  it.each<[string, (on: InteractionSession) => unknown]>([
    ['hidden', (on) => on.archivePath('side')],
    ['renamed and named back', (on) => (on.renamePath('side', 'old'), on.renamePath('old', 'side'))],
  ])('lands with the yes when the path was %s: it has the same steps', async (_what, change) => {
    const { on, call } = await held();
    change(on);
    expect(call.stale!()).toBe(false);
    expect(await call.land(KIM)).toMatchObject({ ok: true, applied: 1 });
    expect(adopted(on)).toEqual([['Kim', 'dots', 'Tue']]);
  });

  it('refuses the yes as a move when the session stands elsewhere, also when the path changed', async () => {
    for (const renames of [false, true]) {
      const { on, call } = await held();
      await click(on, 'bars', 'Tue');
      if (renames) on.renamePath('side', 'old');
      expect([call.stale!(), await call.land(KIM), adopted(on)]).toMatchObject([true, { ok: false, reason: 'POSITION_MOVED' }, []]);
    }
  });
});

describe('a step that stays behind', () => {
  const more = (by: number, name = 'more'): AnalysisSlot => ({ builtin: 'formula', table: 'sales', name, expression: `cups * ${by}` });
  const MORE_ANEW = (by: number) => (on: InteractionSession) => on.registerAnalysis('more', more(by));

  const PERSON = { requestedBy: 'user', computedBy: 'user' } as const;
  const run = (on: InteractionSession, analysisId = 'more', def?: AnalysisSlot) => on.dispatch({ verb: 'analyze', analysisId, ...(def ? { def } : {}), cause: PERSON });
  const pickByMore = (on: InteractionSession, range: [number, number]) => on.dispatch({ verb: 'filter', viewId: 'dots', field: 'more', range, cause: PERSON });

  /** The same as `more(2)`, written in code: it does `meanwhile` while it runs. */
  let meanwhile = () => {};
  const IN_CODE = defineAnalysis({
    id: 'more', kind: 'transform', produces: 'columns', inputs: [],
    build: () => flowChart('double', (scope) => scope.$setValue('more', scope.$getArgs<{ given: number[] }>().given), 'double').build(),
    toRunInput: (rows: readonly object[]) => (meanwhile(), { given: rows.map((row) => (row as { cups: number }).cups * 2) }),
    readOutput: () => ({ ok: true, output: { as: 'columns', table: 'sales', columns: { more: { type: 'float' } } } }),
  });

  /** `side` ran "more" and picked by it, and `main` ran another one under that name. The one of `side` is in force. */
  const twoRunsOf = (made: () => AnalysisSlot) => async (on: InteractionSession) => {
    on.registerAnalysis('more', made());
    await run(on);
    await pickByMore(on, [2, 4]);
    on.switchPath('main');
    on.registerAnalysis('more', more(200));
    await run(on);
    on.registerAnalysis('more', made());
  };
  const twoRuns = twoRunsOf(() => more(2));
  const twoRunsInCode = twoRunsOf(() => IN_CODE);
  /** `side` ran "more", then another one under that name, and picked by that. On `main` a person's act brought the first one and did not land. */
  async function broughtInVain(on: InteractionSession) {
    for (const by of [2, 3]) {
      on.registerAnalysis('more', more(by));
      await run(on);
    }
    await pickByMore(on, [3, 6]);
    on.switchPath('main');
    on.registerAnalysis('more', more(200));
    const begun = run(on, 'more', more(2));
    on.switchPath('third');
    await begun;
    on.switchPath('main');
  }
  /** An assistant declared "more" on `side`, and a person picked by it. */
  async function ofAnAssistant(on: InteractionSession) {
    await vizAsTools(on).call('viz.declare_analysis', { analysisId: 'more', def: more(2) });
    await pickByMore(on, [2, 4]);
    on.switchPath('main');
  }
  /** An assistant proposed a chart on `side`, between two picks. */
  async function aChart(on: InteractionSession) {
    await click(on, 'dots', 'Tue');
    const proposed = await vizAsTools(on).call('viz.propose_chart', { id: 'seen', spec: { mark: 'point', encoding: { x: { field: 'cups' }, y: { field: 'day' } } }, rationale: 'to see it' });
    if (proposed['ok'] !== true) throw new Error(JSON.stringify(proposed));
    await click(on, 'bars', 'Wed');
    on.switchPath('main');
  }

  /** `side` let every day in, measured, and picked. On `main` another chart holds one day, and over one row there is nothing to measure. */
  async function measured(on: InteractionSession) {
    on.registerAnalysis('fit', { builtin: 'correlation', x: 'cups', y: 'cakes' });
    await on.dispatch({ verb: 'filter', viewId: 'bars', field: 'cups', range: [1, 3], cause: PERSON });
    await run(on, 'fit');
    await click(on, 'bars', 'Tue');
    on.switchPath('main');
    await click(on, 'dots', 'Wed');
  }

  type What = { as?: 'agent' | 'user'; has?: typeof twoRuns; then?: (on: InteractionSession) => unknown; engine?: DataProvider };
  async function held({ as = 'agent', has = twoRuns, then = () => {}, engine }: What = {}) {
    const on = buildDashboard(DEF, { analyses: allCalculations, ...(engine ? { providers: { sales: engine } } : {}) }).createSession();
    await click(on, 'bars', 'Mon');
    on.newPathAt('s1', 'third');
    await click(on, 'dots', 'Wed');
    on.newPathAt('s1', 'side');
    await has(on);
    then(on);
    const known = new Set(on.commits('anywhere').map(({ id }) => id));
    const call = await vizAsTools(on, { as }).prepare('viz.paths', { action: 'adopt', name: 'side' });
    if (call.status !== 'ready') throw new Error(JSON.stringify(call));
    /** The steps of the path that stand here now, by the commits that this call landed. */
    const over = () => on.commits('anywhere').filter(({ id }) => !known.has(id)).map(({ cause }) => cause.replayedFrom);
    return { on, call: call as Ready, over };
  }
  /** What `src/agent/README.md` tells a host to show beside the call. */
  function stepsToShow(on: InteractionSession, name: string) {
    const here = new Set(on.commits('path').map(({ id }) => id));
    const all = new Map(on.commits('anywhere').map((commit) => [commit.id, commit]));
    const path = on.paths({ includeArchived: true }).find((known) => known.name === name);
    const steps = [];
    for (let step = path && all.get(path.tip); step && !here.has(step.id); step = all.get(step.parent!)) steps.unshift(step);
    return steps;
  }
  it('is among the ones to show, and a name that no path has gives none', async () => {
    const { on } = await held();
    expect([stepsToShow(on, 'side').length, stepsToShow(on, 'nobody').length]).toEqual([2, 0]);
  });
  type Answer = { steps: { commitId: string; applied: boolean; landedAs?: string; skippedReason?: string }[] };

  /** What the page or a person does while the call waits, or while its first step runs, and how many steps come over. */
  const CASES: [string, What, (on: InteractionSession) => unknown, 'before' | 'during', withYes: number, without: number][] = [
    ['nothing happens', {}, () => {}, 'before', 2, 2],
    ['another analysis is registered under the name of a step', {}, MORE_ANEW(200), 'before', 0, 1],
    ['the same happens while that step runs', { has: twoRunsInCode }, MORE_ANEW(200), 'during', 0, 1],
    ['the same analysis is registered again', {}, MORE_ANEW(2), 'before', 2, 2],
    ['the same analysis is registered again while its step runs', { has: twoRunsInCode }, (on) => on.registerAnalysis('more', IN_CODE), 'during', 0, 1],
    ['the one of the step is registered only now', { then: MORE_ANEW(200) }, MORE_ANEW(2), 'before', 2, 2],
    ['another name holds the column of a step now', { has: ofAnAssistant }, (on) => on.registerAnalysis('other', more(200)), 'before', 0, 0],
    ['a person’s act brought the declaration of a step, and did not land: it is that person’s still', { has: broughtInVain }, () => {}, 'before', 1, 2],
    ['the page declares that one itself, in the same words', { has: broughtInVain }, MORE_ANEW(2), 'before', 1, 2],
    ['a chart was proposed on the path: it is proposed again, not brought over', { has: aChart }, () => {}, 'before', 1, 2],
    ['a person brings the path over: they carry each step as it was', { as: 'user' }, MORE_ANEW(200), 'before', 2, 2],
  ];
  it.each(CASES)('keeps the later ones back too, under a yes: %s', async (_what, what, change, when, withYes, without) => {
    for (const [yes, count] of [[KIM, withYes], [undefined, without]] as const) {
      const { on, call, over } = await held(what);
      const shown = stepsToShow(on, 'side').map(({ id }) => id);
      if (when === 'before') await change(on);
      expect(call.stale!()).toBe(false); // the steps are the ones that were shown
      meanwhile = () => { if (when === 'during') change(on); };
      const { steps } = await call.land(yes) as Answer;
      meanwhile = () => {};
      expect(steps.map(({ commitId }) => commitId)).toEqual(shown);
      expect(steps.filter(({ applied }) => applied)).toHaveLength(count);
      expect(over()).toEqual(steps.filter(({ applied }) => applied).map(({ commitId }) => commitId));
      if (yes) expect(over()).toEqual(steps.slice(0, count).map(({ commitId }) => commitId)); // always the first ones
    }
  });

  it('is also one that ran here and landed nothing', async () => {
    for (const yes of [KIM, undefined]) {
      const { call, over } = await held({ has: measured });
      const { steps } = await call.land(yes) as Answer;
      const [all, fit, pick] = [steps.map(({ applied }) => applied), steps.at(-2)!, steps.at(-1)!];
      expect([all, fit.landedAs, over().includes(pick.commitId)]).toEqual([[true, true, !yes], undefined, !yes]);
    }
  });

  it('leaves the call open to a no where that was the first one, as nothing of it landed', async () => {
    const { call, over } = await held({ has: async (on) => {
      on.registerAnalysis('fit', { builtin: 'correlation', x: 'cups', y: 'cakes' });
      await on.dispatch({ verb: 'select', viewId: 'bars', field: 'day', value: null, cause: PERSON });
      on.newPathAt(on.cursor()!, 'from here');
      on.switchPath('side');
      await run(on, 'fit');
      await click(on, 'bars', 'Tue');
      on.switchPath('from here');
      await click(on, 'dots', 'Wed');
    } });
    expect(await call.land(KIM)).toMatchObject({ applied: 1, steps: [{ applied: true }, { applied: false }] });
    expect(over()).toEqual([]);
    expect(call.decline!({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
  });

  it.each([
    ['cannot write it', 'materializeColumn', 'disk full'],
    ['fails before it is asked to', 'columns', 'the engine went away'],
  ] as const)('is also a calculation that landed its commit and not its column, as the engine %s', async (_what, door, words) => {
    for (const yes of [KIM, undefined]) {
      const engine = memoryProvider({ sales: DEF.data!['sales']!.rows! });
      const { on, call, over } = await held({ as: 'user', engine });
      const works = engine[door].bind(engine) as (...asked: unknown[]) => never;
      let failed = false;
      Object.assign(engine, { [door]: (...asked: unknown[]) => { if (!failed && over().length === 1) throw (failed = true, new Error(words)); return works(...asked); } });
      const { steps } = await call.land(yes) as Answer;
      expect(over()).toEqual(steps.slice(0, yes ? 1 : 2).map(({ commitId }) => commitId)); // `main` has a column of that name, and a yes picks nothing by it
      expect(on.gaps().filter(({ code }) => code === 'effect-failed')).toMatchObject([{ detail: expect.stringContaining(words) as string }]);
      expect(steps[1]!.skippedReason).toBe(yes && `step ${steps[0]!.commitId} of path "side" landed here, but not all that it makes is known to be here, and a later step can rest on it — with an approval the adopt stops there, and the rest of the path was not adopted`);
    }
  });

  it('is named to the ones that were not sent, and once on the record', async () => {
    const { on, call } = await held();
    on.registerAnalysis('more', more(200));
    const { steps } = await call.land(KIM) as Answer;
    expect(steps[0]!.skippedReason).toContain('an agent runs an analysis as it is declared now, or not at all');
    expect(steps[1]!.skippedReason).toBe(`step ${steps[0]!.commitId} of path "side" did not land here, and a later step can rest on it — with an approval the adopt stops there, and the rest of the path was not adopted`);
    expect(on.gaps().filter(({ detail }) => detail === steps[1]!.skippedReason)).toMatchObject([{ code: 'guard-failed', op: 'adoptPath', target: 'side' }]);
    expect(call.decline!({ by: 'user' })).toMatchObject({ reason: 'DECLINED' }); // nothing of it landed
  });
});

describe('a host that wraps the session', () => {
  const later = () => new Promise<void>((done) => setTimeout(done));
  const wrapped = (on: InteractionSession, adoptPath: InteractionSession['adoptPath']) => new Proxy(on, { get: (target, key) => (key === 'adoptPath' ? adoptPath : Reflect.get(target, key, target)) });

  it.each<[string, (on: InteractionSession) => InteractionSession['adoptPath']]>([
    ['with a copy of the options', (on) => (name, options) => on.adoptPath(name, { ...options })],
    ['after a wait', (on) => async (name, options) => (await later(), on.adoptPath(name, options))],
  ])('cannot turn the yes to other steps, %s', async (_what, wrap) => {
    const on = await session();
    const call = await vizAsTools(wrapped(on, wrap(on))).prepare('viz.paths', { action: 'adopt', name: 'side' }) as Ready;
    const landing = call.land(KIM);
    on.renamePath('side', 'old');
    on.renamePath('third', 'side');
    const answer = await landing;
    expect(adopted(on)).toEqual(answer['ok'] === true ? [['Kim', 'dots', 'Tue']] : []);
  });

  it('gets what it always got from a session that the library did not build', async () => {
    const on = await session();
    const call = await vizAsTools(new Proxy(on, { has: (target, key) => key !== showPath && key in target })).prepare('viz.paths', { action: 'adopt', name: 'side' }) as Ready;
    on.renamePath('side', 'old');
    on.renamePath('third', 'side');
    expect(call.stale!()).toBe(false);
    expect(await call.land()).toMatchObject({ ok: true, applied: 1 });
  });
});
