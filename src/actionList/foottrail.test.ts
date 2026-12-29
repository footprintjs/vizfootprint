/** THE REAL THING: the list of FootTrail, as it is on npm. What a page does with the two is shown here. */
import { createActions, createTrail } from 'foottrailjs';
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
const lines = (trail: ReturnType<typeof createTrail>) => trail.steps().map(({ action, by, approved }) => [action, by.kind, approved?.kind]);

describe('with FootTrail', () => {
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

  it('keeps a column from an assistant where the page names it for both: the list by itself does not read the answers of Viz', async () => {
    const seen = async (options: Parameters<typeof page>[0]) => {
      const { session, trail, agent, turn } = page(options);
      await session.dispatch(click('Tue'));
      return JSON.stringify([await turn([{ look: 'viz.whats_here', input: {} }]), agent.look(), trail.record()]);
    };
    expect(await seen({ redact: ['day'] })).toContain('Tue');
    expect(await seen({ redact: ['day'], hidden: ['day'] })).not.toContain('Tue');
  });

  it('is gone after the charts have left, and the session goes on', async () => {
    const { session, trail, charts, agent } = page();
    charts.leave();
    await session.dispatch(click('Mon'));
    expect(lines(trail)).toEqual([]);
    expect(agent.look()).toMatchObject({ offers: [] });
  });
});
