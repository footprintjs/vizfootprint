import { describe, expect, it, vi } from 'vitest';
import { click, joined, KIM, pick } from './madeUpList.coverage.helpers.js';
import type { Agent, Call } from './types.js';

/** An assistant that keeps what it was handed, and lands each call of the dashboard with a yes. */
function madeUpAgent(ask: ReturnType<typeof joined>['ask'], between: () => unknown = () => undefined) {
  const got: Extract<Call, { readonly ask: string }>[] = [];
  const agent = {
    got,
    look: () => 'as before',
    async turn(calls: AsyncIterable<(typeof got)[number]>, approved?: typeof KIM) {
      const answers: unknown[] = [];
      for await (const one of calls) {
        got.push(one);
        await between();
        answers.push(one.ask?.startsWith('viz.') ? await ask(one.ask, one.input, { call: one.call, run: 'r' }, approved) : 'other');
      }
      return answers;
    },
  };
  return agent as unknown as Agent & { readonly got: typeof got };
}

describe('an assistant whose calls are held', () => {
  it('gets a yes for a call as the model sent it, and all else as it came', async () => {
    const { holding, held, ask, session } = joined();
    const agent = madeUpAgent(ask);
    const holds = holding(agent, 'r');
    expect(holds.look()).toBe('as before');
    const calls = [{ ask: 'viz.dispatch', input: pick('Mon'), call: 'c1' }, { ask: 'page.print', input: 1 }, { look: 'viz.rows' }];
    expect(await holds.turn(calls as never, KIM as never)).toMatchObject([{ say: { ok: true } }, 'other', 'other']);
    expect(agent.got.slice(1)).toEqual(calls.slice(1));
    expect(held(agent.got[0]!.input)).toMatchObject({ approvable: true, act: pick('Mon') });
    expect(session.commits('anywhere')).toMatchObject([{ agentCall: { toolCallId: 'c1', runId: 'r' }, approval: { by: 'user', approver: 'Kim' } }]);
  });

  it('has each call held when its turn comes, so that the second yes counts too, and a click in between ends it', async () => {
    const { holding, ask, session } = joined();
    const both = [{ ask: 'viz.dispatch', input: pick('Mon') }, { ask: 'viz.dispatch', input: pick('Tue', 'dots') }];
    expect(await holding(madeUpAgent(ask), 'r').turn(both as never, KIM as never)).toMatchObject([{ say: { ok: true } }, { say: { ok: true } }]);
    expect(await holding(madeUpAgent(ask, () => session.dispatch(click('Tue'))), 'r').turn([{ ask: 'viz.dispatch', input: pick('Mon') }] as never, KIM as never)).toMatchObject([{ say: { ok: false } }]);
  });

  it('gets an answer for a call without an input and without a run', async () => {
    const { holding, ask } = joined({ gestures: ['clear_all'] });
    const agent = madeUpAgent((name, input) => ask(name, input));
    expect(await holding(agent).turn([{ ask: 'viz.clear_all' }] as never)).toHaveLength(1);
    expect(agent.got[0]!.input).toHaveProperty('status');
  });

  it('refuses a call that cannot be held, and tells the page: it never goes on as it came, past the question', async () => {
    const faults: unknown[] = [];
    const { holding, held, ask, session } = joined({ onFault: (fault) => faults.push(fault) });
    const agent = madeUpAgent(ask);
    const broken = new Error('no');
    const [read, noNames] = [vi.spyOn(session, 'commits').mockImplementationOnce(() => { throw broken; }), vi.spyOn(crypto, 'getRandomValues')];
    noNames.mockImplementationOnce(() => { throw broken; });
    const calls = [{ ask: 'viz.dispatch', input: pick('Mon') }, { ask: 'viz.dispatch', input: pick('Mon'), call: 'c2' }];
    expect(await holding(agent, 'r').turn(calls as never)).toMatchObject([{ refused: 'GONE' }, { refused: 'GONE' }]);
    expect(agent.got.map(({ input }) => held(input))).toEqual([undefined, undefined]);
    expect(faults).toEqual([broken, broken]);
    read.mockRestore();
    noNames.mockRestore();
    expect(session.commits('anywhere')).toEqual([]);
  });

  it('holds calls on a page without `https` too, where a browser gives no `randomUUID`', async () => {
    const { hold, held } = joined();
    vi.stubGlobal('crypto', { getRandomValues: (into: Uint32Array) => into.fill(7) });
    const one = await hold('viz.dispatch', pick('Mon'));
    vi.unstubAllGlobals();
    expect(held(JSON.parse(JSON.stringify(one)))).toBe(one);
  });
});
