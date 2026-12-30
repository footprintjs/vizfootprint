/** THE REAL THING: the list of FootTrail, as it is on npm. What a page does with the two is shown here. */
import { createActions, createTrail, openTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList, type JoinActionListOptions, type JoinedActionList } from './joinActionList.js';
import { click, dashboard, pick } from './madeUpList.coverage.helpers.js';
import type { ActionList, Calls } from './types.js';

const KIM = { kind: 'user', id: 'Kim' } as const;

/** A page whose rule is that a person says yes to every act of an assistant that lands a commit. */
function page({ redact = [], ...options }: JoinActionListOptions & { readonly redact?: readonly string[] } = {}) {
  const session = dashboard().createSession();
  const trail = createTrail({ redact: [...redact] });
  const actions = createActions(trail);
  let charts: JoinedActionList;
  let asked = 0;
  const mayGo = (input: unknown): false | string => {
    const held = charts.held(input);
    if (!held) return 'This call was not held.';
    return held.status === 'ready' && held.approvable === true && 'Shall I?';
  };
  const askingFirst: ActionList = {
    ...actions,
    add: (name, action) => actions.add(name, action.looks ? action : { ...action, confirm: ({ input }) => mayGo(input) }),
  };
  charts = joinActionList(session, askingFirst, options);
  const plain = actions.agent({ kind: 'agent', run: 'run-1' });
  const agent = charts.holding(plain, 'run-1');
  const turn = (calls: Calls, says: typeof KIM | false = KIM, by = agent) => {
    by.look('viz.dispatch');
    return by.turn(calls, () => ((asked += 1), says));
  };
  return { session, trail, charts, agent, plain, turn, asked: () => asked };
}
/** What the trail says between the first line of the dashboard and its last one. */
const lines = (trail: ReturnType<typeof createTrail>) => trail.steps().filter(({ action }) => action !== 'joined' && action !== 'left').map(({ action, by, approved }) => [action, by.kind, approved?.kind]);

describe('with FootTrail', () => {
  it('begins anew in a trail from an earlier visit, where the page says so as in the guide', async () => {
    const { session, trail } = page();
    await session.dispatch(click('Tue'));
    const saved = openTrail(trail.save()), list = createActions(saved);
    list.begin('new-visit', { by: 'system' }).done(Object.fromEntries(Object.keys(saved.state()).map((name) => [name, undefined])));
    joinActionList(dashboard().createSession(), list);
    expect(list.agent({ kind: 'agent', run: 'run-2' }).look().state).toEqual({});
  });

  it('writes a line for a click of a person, and one for what an assistant did with a yes', async () => {
    const { session, trail, turn } = page();
    await session.dispatch(click('Mon'));
    const [answer] = await turn([{ ask: 'viz.dispatch', input: pick('Tue'), call: 'c1' }]);
    expect(answer).toMatchObject({ ended: 'done', say: { ok: true } });
    expect(lines(trail)).toEqual([['viz.dispatch', 'user', undefined], ['viz.dispatch', 'agent', 'user']]);
    expect(session.commits('anywhere').at(-1)).toMatchObject({ value: 'Tue', agentCall: { toolCallId: 'c1', runId: 'run-1' }, approval: { by: 'user', approver: 'Kim' } });
  });

  it('does nothing after a no, and the session knows of it', async () => {
    const { session, turn } = page();
    const [answer] = await turn([{ ask: 'viz.dispatch', input: pick('Tue'), call: 'c1' }], false);
    expect(answer).toMatchObject({ refused: 'needs a yes' });
    expect(session.commits('anywhere')).toEqual([]);
    expect(session.gaps()).toMatchObject([{ code: 'declined' }]);
  });

  it('asks nobody about an act that Viz would refuse', async () => {
    const { turn, asked } = page();
    const [answer] = await turn([{ ask: 'viz.dispatch', input: { ...pick('Tue'), field: 'dya' }, call: 'c1' }]);
    expect(answer).toMatchObject({ say: { ok: false } });
    expect(asked()).toBe(0);
    await turn([{ ask: 'viz.dispatch', input: pick('Tue'), call: 'c2' }]);
    expect(asked()).toBe(1);
  });

  it('lets no call pass that nobody has held: the rule asks, and a yes for it is refused', async () => {
    const { session, turn, plain, asked } = page();
    const [answer] = await turn([{ ask: 'viz.dispatch', input: pick('Tue') }], KIM, plain);
    expect(answer).toMatchObject({ refused: 'by the app', say: { ok: false, reason: 'NOTHING_HELD' } });
    expect([asked(), session.commits('anywhere')]).toEqual([1, []]);
  });

  it('answers a look in the same turn, without a line', async () => {
    const { trail, turn } = page();
    const [here] = await turn([{ look: 'viz.whats_here', input: {} }]);
    expect(here).toMatchObject({ say: { ok: true, defaultTable: 'sales' } });
    expect(lines(trail)).toEqual([]);
  });

  it('keeps a value that the page redacts out of the trail, and not out of the answers of Viz, as the guide says', async () => {
    const { session, trail, agent, turn } = page({ redact: ['day'] });
    await session.dispatch(click('Tue'));
    const heard = JSON.stringify(await turn([{ look: 'viz.whats_here', input: {} }]));
    expect([heard.includes('Tue'), JSON.stringify([agent.look(), trail.record()]).includes('Tue')]).toEqual([true, false]);
  });

  it('is gone after the charts have left, with all that the list knew of them, and the session goes on', async () => {
    const { session, trail, charts, agent } = page();
    await session.dispatch(click('Tue'));
    expect(agent.look().state).toEqual({ 'viz:commit': 's1', 'viz:selection:bars': 's1' });
    charts.leave();
    await session.dispatch(click('Mon'));
    expect(lines(trail)).toHaveLength(1);
    expect(agent.look()).toMatchObject({ offers: [], state: {} });
  });

  it('tells a trail from an earlier visit where the dashboard stands, and all that stands there where its session comes along, as the guide says', async () => {
    const { session, trail } = page();
    await session.dispatch(click('Tue'));
    await session.dispatch(click(null));
    await session.dispatch(click('Mon', 'dots'));
    const reopened = dashboard().createSession();
    await reopened.replay(session.commits('anywhere').slice(0, 2));
    for (const [next, state] of [[reopened, { 'viz:commit': 's2', 'viz:selection:dots': 's3' }], [dashboard().createSession(), { 'viz:selection:dots': 's3' }]] as const) {
      const list = createActions(openTrail(trail.save()));
      joinActionList(next, list);
      expect(list.agent({ kind: 'agent', run: 'run-2' }).look().state).toEqual(state);
    }
  });

  it('says that nobody knows what a call has changed that is at work when the charts leave, and the next dashboard is told right', async () => {
    const actions = createActions(createTrail()), session = dashboard().createSession();
    const charts = joinActionList(session, actions);
    const agent = actions.agent({ kind: 'agent', run: 'run-1' });
    agent.look('viz.dispatch');
    const answering = agent.ask('viz.dispatch', pick('Tue'));
    charts.leave();
    expect([await answering, session.commits('anywhere').length]).toMatchObject([{ ended: 'done', changes: 'not known' }, 1]);
    const next = dashboard().createSession();
    joinActionList(next, actions);
    await next.dispatch(click('Mon', 'dots'));
    expect(agent.look().state).toEqual({ 'viz:commit': 's1', 'viz:selection:dots': 's1' });
  });

  it('lets an assistant pick by name whatever a person did meanwhile, and clear all only what it has seen', async () => {
    const actions = createActions(createTrail()), session = dashboard().createSession();
    joinActionList(session, actions, { gestures: ['clear_all', 'step'] });
    const agent = actions.agent({ kind: 'agent', run: 'run-1' });
    const at = () => session.commits('anywhere').length;
    for (const name of ['viz.dispatch', 'viz.clear_all', 'viz.step']) agent.look(name);
    await session.dispatch(click('Tue'));
    expect(await agent.turn([{ ask: 'viz.dispatch', input: pick('Mon', 'dots') }])).toMatchObject([{ ended: 'done' }]);
    await session.dispatch(click('Mon'));
    expect([await agent.turn([{ ask: 'viz.clear_all' }]), at()]).toMatchObject([[{ refused: 'gone on', now: { state: { 'viz:selection:bars': 's3' } } }], 3]);
    expect([await agent.turn([{ ask: 'viz.clear_all' }, { ask: 'viz.step', input: { to: 'back' } }, { ask: 'viz.step', input: { to: 'back' } }]), at()]).toMatchObject([[{ ended: 'done' }, { ended: 'done' }, { ended: 'done' }], 4]);
  });

  it('takes a call that the page held by itself for the run of the assistant, as the guide says, and none that was held for no run', async () => {
    const { session, charts, plain } = page();
    plain.look('viz.dispatch');
    const [forNoRun, forThisRun] = [await charts.hold('viz.dispatch', pick('Mon')), await charts.hold('viz.dispatch', pick('Mon'), { runId: 'run-1' })];
    expect(await plain.turn([{ ask: 'viz.dispatch', input: forNoRun }], () => KIM)).toMatchObject([{ refused: 'does not fit' }]);
    expect(await plain.turn([{ ask: 'viz.dispatch', input: forThisRun }], () => KIM)).toMatchObject([{ ended: 'done' }]);
    expect(session.commits('anywhere')).toMatchObject([{ approval: { by: 'user' } }]);
  });

  it('takes a way back by its own name only, held and not held, so that it cannot go past the look', async () => {
    const actions = createActions(createTrail()), session = dashboard().createSession();
    const charts = joinActionList(session, actions, { names: 'api-safe' });
    const plain = actions.agent({ kind: 'agent', run: 'run-1' });
    await session.dispatch(click('Mon'));
    plain.look('dispatch');
    await session.dispatch(click('Tue', 'dots'));
    for (const agent of [plain, charts.holding(plain, 'run-1')]) {
      expect(await agent.turn([{ ask: 'dispatch', input: { verb: 'fork', fromCommitId: 's1' } }])).toMatchObject([{ refused: 'does not fit', why: [expect.stringContaining('ask for "fork"')] }]);
      agent.look('dispatch');
    }
    expect(session.cursor()).toBe('s2');
  });

  it('has two dashboards in one list: one assistant with held calls on both, and one that leaves takes only its own along', async () => {
    const actions = createActions(createTrail()), [east, west] = [dashboard().createSession(), dashboard().createSession()];
    const [first, second] = [joinActionList(east, actions, { namespace: 'east' }), joinActionList(west, actions, { namespace: 'west' })];
    const agent = second.holding(first.holding(actions.agent({ kind: 'agent', run: 'run-1' }), 'run-1'), 'run-1');
    for (const name of ['east.dispatch', 'west.dispatch']) agent.look(name);
    const calls = ['east', 'west', 'east'].map((side) => ({ ask: `${side}.dispatch`, input: pick('Mon') }));
    expect(await agent.turn(calls)).toMatchObject([{ ended: 'done' }, { ended: 'done' }, { ended: 'done' }]);
    first.leave();
    expect(agent.look().state).toEqual({ 'west:commit': 's1', 'west:selection:bars': 's1' });
  });

  it('stops after a call that Viz refuses, and the session has one refusal and not one for each of the rest', async () => {
    const { session, turn } = page();
    const wrong = { ask: 'viz.dispatch', input: { ...pick('Tue'), field: 'dya' } };
    expect(await turn([wrong, wrong, null as never, wrong])).toMatchObject([{ refused: 'by the app' }, { refused: 'not done' }, { refused: 'not done' }, { refused: 'not done' }]);
    expect(session.gaps()).toHaveLength(1);
  });

  it('can forbid what nobody can be asked about, with the rule from the guide', async () => {
    const actions = createActions(createTrail()), session = dashboard().createSession();
    const goesBack = (input: unknown): boolean => {
      const held = charts.held(input);
      return held?.status === 'ready' && held.approvable === false;
    };
    const mine: ActionList = {
      ...actions,
      add: (name, action) => actions.add(name, { ...action, check: (question) => action.check?.(question) || (goesBack(question.input) && 'Only a person does this.') }),
    };
    const charts: JoinedActionList = joinActionList(session, mine, { gestures: ['step'] });
    const agent = charts.holding(actions.agent({ kind: 'agent', run: 'run-1' }), 'run-1');
    await session.dispatch(click('Mon'));
    await session.dispatch(click('Tue'));
    for (const [ask, input] of [['viz.step', { to: 's1' }], ['viz.fork', { fromCommitId: 's1' }], ['viz.paths', { action: 'new', commitId: 's1' }]] as const) {
      agent.look(ask);
      expect(await agent.turn([{ ask, input }])).toMatchObject([{ refused: 'does not fit', why: ['Only a person does this.'] }]);
    }
    agent.look('viz.dispatch');
    expect(await agent.turn([{ ask: 'viz.dispatch', input: pick('Mon') }])).toMatchObject([{ ended: 'done' }]);
    expect(session.cursor()).toBe('s3');
  });
});
