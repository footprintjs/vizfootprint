/**
 * A YES TO ADOPT A PATH IS FOR WHAT IT WOULD HAVE BROUGHT OVER when the call was prepared.
 *
 * | meanwhile, with the session back where it stood | `stale()` | a land with a yes          | a land without one |
 * |-------------------------------------------------|-----------|----------------------------|--------------------|
 * | nothing                                         | false     | lands                      | lands              |
 * | another path got the name                       | true      | refused, and nothing lands | adopts that one    |
 * | it got a step more, or lost one                 | true      | refused, and nothing lands | adopts what it has |
 * | the name is gone, or is there only now          | true      | refused, and nothing lands | as it is now       |
 * | it was hidden, or renamed and named back        | false     | lands                      | lands              |
 * | the page registered an analysis, and the path   | true      | refused, and nothing lands | brings over what   |
 * | has an analysis step                            |           |                            | an agent may now   |
 * | the same, for a person's own port               | false     | lands                      | lands              |
 *
 * Each of the path's own holds through a port that pages path events too: that one reads its arguments again at the land.
 */
import { describe, expect, it } from 'vitest';
import { allCalculations } from '../calculations/index.js';
import { buildDashboard, type AnalysisSlot, type DashboardDef } from '../def/index.js';
import type { InteractionSession } from '../session/index.js';
import { showPath } from '../session/shownPath.js';
import { vizAsTools, type VizPrepared } from './index.js';

type Ready = Extract<VizPrepared, { status: 'ready' }>;
const KIM = { approval: { by: 'user', approver: 'Kim' } } as const;

const DEF: DashboardDef = {
  data: { sales: { rows: [{ id: 'a', day: 'Mon', cups: 1 }, { id: 'b', day: 'Tue', cups: 2 }, { id: 'c', day: 'Wed', cups: 3 }], key: 'id' } },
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
    expect([JSON.stringify(answer).includes('would bring over is not known to be the same as when this call was prepared'), adopted(first.on)]).toEqual([true, []]);
    expect(first.call.decline!({ by: 'user' })).toMatchObject({ reason: 'DECLINED' }); // nothing of it landed
    await second.call.land();
    expect(adopted(second.on)).toEqual(without);
  });

  it('refuses the yes for a path that is there only now', async () => {
    const { on, call } = await held('new');
    on.renamePath('side', 'new');
    expect([call.stale!(), (await call.land(KIM))['ok'], adopted(on)]).toEqual([true, false, []]);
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

describe('an analysis that the page registers meanwhile', () => {
  const more = (by: number, name = 'more'): AnalysisSlot => ({ builtin: 'formula', table: 'sales', name, expression: `cups * ${by}` });

  const PERSON = { requestedBy: 'user', computedBy: 'user' } as const;
  const run = (on: InteractionSession) => on.dispatch({ verb: 'analyze', analysisId: 'more', cause: PERSON });

  /** `side` ran "more" and picked by it, and `main` ran another one under that name. The one of `side` is in force. */
  async function twoRuns(on: InteractionSession) {
    on.registerAnalysis('more', more(2));
    await run(on);
    await on.dispatch({ verb: 'filter', viewId: 'dots', field: 'more', range: [2, 4], cause: PERSON });
    on.switchPath('main');
    on.registerAnalysis('more', more(200));
    await run(on);
    on.registerAnalysis('more', more(2));
  }
  /** An assistant declared "more" itself, on `side`. */
  const declare = (on: InteractionSession, by: number) => vizAsTools(on).call('viz.declare_analysis', { analysisId: 'more', def: more(by) });
  async function ofAnAssistant(on: InteractionSession) {
    await declare(on, 2);
    on.switchPath('main');
  }
  /** …and another one on `main`, which is in force. */
  async function twoOfAnAssistant(on: InteractionSession) {
    await ofAnAssistant(on);
    await declare(on, 200);
  }

  /** `side` ran "more" and "two". On `main` a person's act brought the "more" of `side` and did not land, so no commit declares it yet. */
  async function broughtInVain(on: InteractionSession) {
    on.registerAnalysis('two', more(3, 'two'));
    await on.dispatch({ verb: 'analyze', analysisId: 'two', cause: PERSON });
    await twoRuns(on);
    on.registerAnalysis('more', more(200));
    const begun = on.dispatch({ verb: 'analyze', analysisId: 'more', def: more(2), cause: PERSON });
    on.switchPath('third');
    await begun;
    on.switchPath('main');
  }

  async function held({ as = 'agent', name = 'side', has = twoRuns, then = () => {} }: { as?: 'agent' | 'user'; name?: string; has?: typeof twoRuns; then?: (on: InteractionSession) => void } = {}) {
    const on = buildDashboard(DEF, { analyses: allCalculations }).createSession();
    await click(on, 'bars', 'Mon');
    on.newPathAt('s1', 'third');
    await click(on, 'dots', 'Wed');
    await click(on, 'bars', 'Wed');
    on.newPathAt('s1', 'side');
    await has(on);
    then(on);
    const before = on.commits('anywhere').length;
    const call = await vizAsTools(on, { as }).prepare('viz.paths', { action: 'adopt', name });
    if (call.status !== 'ready') throw new Error(JSON.stringify(call));
    return { on, call: call as Ready, landed: () => on.commits('anywhere').length - before };
  }

  const MORE_ANEW = (on: InteractionSession) => on.registerAnalysis('more', more(200));
  it.each<[string, Parameters<typeof held>[0], (on: InteractionSession) => void, was: number, is: number]>([
    ['a step stays behind now, and the pick after it comes over alone', {}, MORE_ANEW, 2, 1],
    ['a step comes over only now', { then: MORE_ANEW }, (on) => on.registerAnalysis('more', more(2)), 1, 2],
    ['another name holds the column of a step now', { has: ofAnAssistant }, (on) => on.registerAnalysis('other', more(200)), 1, 0],
    ['the page makes its own what an assistant had declared, in the same words', { has: twoOfAnAssistant }, MORE_ANEW, 1, 0],
  ])('refuses the yes when %s', async (_what, what, change, was, is) => {
    const [first, second, unchanged] = [await held(what), await held(what), await held(what)];
    for (const { on, call } of [first, second]) {
      expect(call.stale!()).toBe(false);
      change(on);
      expect(call.stale!()).toBe(true);
    }
    expect([(await first.call.land(KIM))['ok'], first.landed()]).toEqual([false, 0]);
    expect([(await unchanged.call.land(KIM))['applied'], (await second.call.land())['applied']]).toEqual([was, is]);
  });

  it('stops at the next step when it happens while the path is brought over, and does not without a yes', async () => {
    for (const yes of [KIM, undefined]) {
      const { on, call, landed } = await held();
      const landing = call.land(yes);
      on.registerAnalysis('more', more(200)); // the first step is on its way
      const answer = await landing as { steps: { applied: boolean; skippedReason?: string }[] };
      expect(landed()).toBe(yes ? 0 : 1); // the first step stays behind. The one after it picks by "more", and another one stands there
      expect(answer.steps.map(({ applied }) => applied)).toEqual([false, !yes]);
      if (yes) {
        expect(answer.steps[1]!.skippedReason).toContain('another analysis was declared while path "side" was brought over');
        expect(on.gaps().at(-1)).toMatchObject({ code: 'guard-failed', op: 'adoptPath', target: 'side' });
      }
    }
  });

  it('goes on when its own step is the first commit of a declaration, and still stops for one of somebody else', async () => {
    for (const isAnother of [false, true]) {
      const { on, call, landed } = await held({ has: broughtInVain });
      expect([on.analysisDeclaredBy('more'), call.stale!()]).toMatchObject([{ by: 'unlanded', actor: 'user' }, false]);
      const landing = call.land(KIM);
      while (isAnother && landed() < 2) await null; // "two" and "more" are over, and the pick is still to come
      if (isAnother) on.registerAnalysis('two', more(300, 'two'));
      expect(await landing).toMatchObject(isAnother ? { applied: 2, skipped: 1 } : { applied: 3, skipped: 0 });
      expect(on.analysisDeclaredBy('more')).toMatchObject({ by: 'act', actor: 'agent' });
    }
  });

  it.each<[string, Parameters<typeof held>[0]]>([
    ['a person carries each step as it was', { as: 'user' }],
    ['the path has no analysis step', { name: 'third' }],
  ])('goes on when it happens then, where %s', async (_what, what) => {
    const { on, call, landed } = await held(what);
    const landing = call.land(KIM);
    on.registerAnalysis('more', more(200));
    expect(await landing).toMatchObject({ applied: 2, skipped: 0 });
    expect(landed()).toBe(2);
  });

  it.each<[string, Parameters<typeof held>[0], AnalysisSlot]>([
    ['is the same one again', {}, more(2)],
    ['is another one, and the path has no analysis step', { name: 'third' }, more(200)],
    ['is another one, and a person brings the path over: they carry each step as it was', { as: 'user' }, more(200)],
  ])('lands with the yes when it %s', async (_what, what, slot) => {
    const { on, call, landed } = await held(what);
    on.registerAnalysis('more', slot);
    expect(call.stale!()).toBe(false);
    expect(await call.land(KIM)).toMatchObject({ ok: true, skipped: 0 });
    expect(landed()).toBe(2);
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
