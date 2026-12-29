import { describe, expect, it, vi } from 'vitest';
import { click, joined, KIM, pick, TWICE } from './madeUpList.coverage.helpers.js';

describe('a yes', () => {
  it('lands exactly the call that was held, and stands on the commit', async () => {
    const { hold, ask, session, entries } = joined();
    const held = await hold('viz.dispatch', pick('Mon'), { toolCallId: 'c1', runId: 'r' });
    expect(await ask('viz.dispatch', held, { call: 'c1', run: 'r' }, KIM)).toMatchObject({ say: { ok: true } });
    expect(session.commits('anywhere')).toMatchObject([{ agentCall: { toolCallId: 'c1', runId: 'r' }, approval: { by: 'user', approver: 'Kim' } }]);
    expect(entries).toMatchObject([{ input: { verb: 'select', viewId: 'bars' }, approved: KIM }]);
  });

  it('counts for nothing that was not shown', async () => {
    const { hold, ask, session } = joined();
    const held = await hold('viz.dispatch', pick('Mon'));
    for (const input of [pick('Mon'), { ...held }, 'text', null]) expect(await ask('viz.dispatch', input, {}, KIM)).toMatchObject({ refused: 'NOTHING_HELD' });
    expect(await ask('viz.paths', held, {}, KIM)).toMatchObject({ refused: 'NOTHING_HELD' });
    expect(session.commits('anywhere')).toEqual([]);
  });

  it('is over when the dashboard has moved on since', async () => {
    const { hold, ask, session } = joined();
    const held = await hold('viz.dispatch', pick('Mon'));
    await session.dispatch(click('Tue'));
    expect(await ask('viz.dispatch', held, {}, KIM)).toMatchObject({ refused: 'CHANGED_SINCE' });
    expect(session.commits('anywhere')).toHaveLength(1);
  });

  it('is not for another calculation that got the same name meanwhile', async () => {
    const { session, hold, ask, entries } = joined();
    session.registerAnalysis('twice', TWICE.def);
    const held = await hold('viz.dispatch', { verb: 'analyze', analysisId: 'twice' });
    session.registerAnalysis('twice', { ...TWICE.def, expression: 'cups * 200' });
    expect(await ask('viz.dispatch', held, {}, KIM)).toMatchObject({ refused: 'CHANGED_SINCE' });
    expect([entries, session.commits('anywhere')]).toEqual([[], []]);
  });

  it('is not for a path with other steps than the ones it had when the call was held', async () => {
    for (const [change, landed] of [[false, true], [true, false]]) {
      const { session, hold, ask } = joined();
      await session.dispatch(click('Mon'));
      session.newPathAt('s1', 'side');
      await session.dispatch(click('Tue', 'dots'));
      session.switchPath('main');
      const held = await hold('viz.paths', { action: 'adopt', name: 'side' });
      if (change) {
        session.switchPath('side');
        await session.dispatch(click('Mon', 'dots'));
        session.switchPath('main');
      }
      expect(await ask('viz.paths', held, {}, KIM)).toMatchObject({ say: { ok: landed } });
      expect(session.commits('anywhere').filter(({ approval }) => approval)).toHaveLength(landed ? 1 : 0);
    }
  });

  it('for the second of two calls counts when that one is held after the first has landed', async () => {
    for (const late of [true, false]) {
      const { session, hold, ask } = joined();
      const [first, second] = [await hold('viz.dispatch', pick('Mon')), late ? undefined : await hold('viz.dispatch', pick('Tue', 'dots'))];
      await ask('viz.dispatch', first, {}, KIM);
      expect(await ask('viz.dispatch', second ?? await hold('viz.dispatch', pick('Tue', 'dots')), {}, KIM)).toMatchObject({ say: { ok: late } });
      expect(session.commits('anywhere')).toHaveLength(late ? 2 : 1);
    }
  });

  it('can be missing: a held call lands without one, with everything that the page said of it', async () => {
    const { hold, ask, session } = joined();
    await ask('viz.dispatch', await hold('viz.dispatch', pick('Mon'), { toolCallId: 'c1', correlationId: 'turn-7' }));
    expect(session.commits('anywhere')).toMatchObject([{ agentCall: { toolCallId: 'c1' }, correlationId: 'turn-7' }]);
  });

  it('can be asked for by a list that writes the question down: a held call says the names in it, and no value', async () => {
    const { hold } = joined();
    const held = await hold('viz.dispatch', pick('Mon'));
    expect(JSON.parse(JSON.stringify(held))).toEqual({ held: expect.stringMatching(/^held-/), tool: 'viz.dispatch', verb: 'select', viewId: 'bars' });
    expect(held).toMatchObject({ status: 'ready', approvable: true, act: pick('Mon') });
  });

  it('can be asked for by a rule of the page, which knows a held call from something that only looks like one', async () => {
    const { hold, held: heldOf } = joined();
    const held = await hold('viz.dispatch', pick('Mon'));
    expect(heldOf(held)).toBe(held);
    expect(heldOf(JSON.parse(JSON.stringify(held)))).toBe(held);
    for (const input of [{ ...held }, { held: 'held-1' }, { held: 1 }, pick('Mon'), 'Mon', null, undefined]) expect(heldOf(input)).toBeUndefined();
  });

  it('is for a copy of the held call too, in a list that copies what an assistant sends, and for none that is not here', async () => {
    const { hold, ask, session } = joined({ gestures: ['open'] });
    const held = await hold('viz.open', { viewId: 'bars' });
    const copy = JSON.parse(JSON.stringify(held));
    expect(await ask('viz.open', { ...copy, held: 'held-1' })).toMatchObject({ refused: 'GONE' });
    expect(await ask('viz.open', { ...copy, held: 'held-1' }, {}, KIM)).toMatchObject({ refused: 'GONE' });
    expect(session.commits('anywhere')).toEqual([]);
    expect(await ask('viz.open', copy, {}, KIM)).toMatchObject({ say: { ok: true } });
    expect(await ask('viz.open', held, {}, KIM)).toMatchObject({ refused: 'HANDED_IN' });
  });

  it('counts for a thousand held calls by their names, and for an older one by the object itself', async () => {
    const { hold, ask, session } = joined();
    await session.dispatch(click('Mon'));
    const all = [];
    for (let at = 0; at <= 1000; at++) all.push(await hold('viz.bookmark', { label: `moment ${at}` }));
    const [oldest, second] = all.map((held) => JSON.parse(JSON.stringify(held)));
    expect(await ask('viz.bookmark', oldest)).toMatchObject({ refused: 'GONE' });
    expect(await ask('viz.bookmark', second)).toMatchObject({ say: { ok: true } });
    expect(await ask('viz.bookmark', all[0])).toMatchObject({ say: { ok: true } });
  });

  it('counts once', async () => {
    const { hold, ask, session, entries } = joined();
    const held = await hold('viz.dispatch', pick('Mon'));
    await ask('viz.dispatch', held, {}, KIM);
    expect(await ask('viz.dispatch', held, {}, KIM)).toMatchObject({ refused: 'HANDED_IN' });
    expect([entries.length, session.commits('anywhere').length]).toEqual([1, 1]);
  });

  it('does not count where Viz says no and leaves the call open', async () => {
    const { hold, ask, session } = joined();
    await session.dispatch(click('Mon'));
    const held = await hold('viz.fork', { fromCommitId: 's1' });
    expect(await ask('viz.fork', held, {}, KIM)).toMatchObject({ refused: 'NOTHING_TO_APPROVE' });
    expect(await ask('viz.fork', held)).toMatchObject({ say: { ok: true } });
    expect(await ask('viz.fork', held)).toMatchObject({ refused: 'HANDED_IN' });
  });

  it('is for the call that was held, and not for one of another name', async () => {
    const { hold, ask, session } = joined();
    const held = await hold('viz.dispatch', pick('Mon'), { toolCallId: 'a', runId: 'r' });
    expect(await ask('viz.dispatch', held, { call: 'b' }, KIM)).toMatchObject({ refused: 'OTHER_CALL' });
    expect(await ask('viz.dispatch', held, { call: 'a', run: 'other' }, KIM)).toMatchObject({ refused: 'OTHER_CALL' });
    expect(session.commits('anywhere')).toEqual([]);
    expect(await ask('viz.dispatch', held, { call: 'a', run: 'r' }, KIM)).toMatchObject({ say: { ok: true } });
  });

  it('is for the run that the call was held for, also where the one that asks for it says no run', async () => {
    const { hold, ask, session } = joined();
    const held = await hold('viz.dispatch', pick('Mon'), { toolCallId: 'a', runId: 'r' });
    for (const by of [{}, { call: 'a' }, { run: '' }, { run: 'other' }]) expect(await ask('viz.dispatch', JSON.parse(JSON.stringify(held)), by)).toMatchObject({ refused: 'OTHER_CALL' });
    expect(session.commits('anywhere')).toEqual([]);
  });

  it('is not for a copy with other words beside the name: a rule of the page may have read those', async () => {
    const { hold, ask, session } = joined();
    const copy = JSON.parse(JSON.stringify(await hold('viz.dispatch', pick('Mon'))));
    const broken = new Proxy(copy, { ownKeys: () => { throw new Error('no keys'); } });
    for (const input of [{ ...copy, viewId: 'dots' }, { ...copy, verb: 'open' }, { ...copy, more: 1 }, { held: copy.held }, broken]) expect(await ask('viz.dispatch', input, {}, KIM)).toMatchObject({ refused: 'GONE' });
    expect(session.commits('anywhere')).toEqual([]);
    expect(await ask('viz.dispatch', copy, {}, KIM)).toMatchObject({ say: { ok: true } });
  });

  it('is not asked for where it could not count: the list hears it before it asks a person', async () => {
    const { hold, ask, actions } = joined();
    const wrong = (input: unknown, by = {}) => actions.get('viz.dispatch')!.check({ input, by: { kind: 'agent', ...by } });
    const [held, declined] = [await hold('viz.dispatch', pick('Mon'), { runId: 'r' }), await hold('viz.dispatch', pick('Tue'))];
    expect([wrong(pick('Mon')), wrong(held, { run: 'r' }), wrong(declined)]).toEqual([false, false, false]);
    actions.get('viz.dispatch')!.declined(declined, KIM);
    expect([wrong(held), wrong(declined), wrong({ held: 'held-1' })]).toEqual([expect.stringContaining('another run'), expect.stringContaining('said no'), expect.stringContaining('not here')]);
    await ask('viz.dispatch', held, { run: 'r' });
    expect(wrong(held, { run: 'r' })).toContain('counts once');
  });

  it('is not asked for once the dashboard stands elsewhere, and is again when it is back', async () => {
    const { hold, session, actions } = joined();
    const wrong = (input: unknown) => actions.get('viz.dispatch')!.check({ input, by: { kind: 'agent' } });
    await session.dispatch(click('Mon'));
    const held = await hold('viz.dispatch', pick('Tue'));
    await session.dispatch(click('Mon', 'dots'));
    expect(wrong(held)).toContain('stands elsewhere');
    session.seek('s1');
    expect(wrong(held)).toBe(false);
  });

  it('is not asked for again after a landing that Viz refused: it would give the same no', async () => {
    const { hold, ask, session, actions } = joined();
    const held = await hold('viz.dispatch', pick('Mon'));
    const dispatch = vi.spyOn(session, 'dispatch').mockResolvedValueOnce({ ok: false, rejection: { code: 'guard-failed', detail: 'no' } } as never);
    expect(await ask('viz.dispatch', held, {}, KIM)).toMatchObject({ say: { ok: false } });
    dispatch.mockRestore();
    expect(actions.get('viz.dispatch')!.check({ input: held, by: { kind: 'agent' } })).toContain('counts once');
    expect(session.commits('anywhere')).toEqual([]);
  });

  it('counts from somebody whose name no commit can hold, and the commit says what kind of actor it was', async () => {
    const { hold, ask, session } = joined();
    for (const id of ['', 'K'.repeat(257)]) expect(await ask('viz.dispatch', await hold('viz.dispatch', pick('Mon')), {}, { kind: 'user', id })).toMatchObject({ say: { ok: true } });
    expect(session.commits('anywhere').map(({ approval }) => approval)).toEqual([{ by: 'user' }, { by: 'user' }]);
  });

  it('changes nothing for a call that Viz refused when it was held', async () => {
    const { hold, ask, entries } = joined();
    const held = await hold('viz.dispatch', { verb: 'fly' });
    expect(await ask('viz.dispatch', held, {}, KIM)).toEqual({ refused: 'PAYLOAD_INVALID', say: held.status === 'refused' && held.result });
    expect(entries).toEqual([]);
  });

  it('or a no for something that is not held changes nothing, and a no by nobody known ends the call all the same', async () => {
    const { hold, ask, actions, session } = joined();
    const { declined } = actions.get('viz.dispatch')!;
    const held = await hold('viz.dispatch', pick('Mon'));
    declined(pick('Mon'), KIM);
    expect(session.gaps()).toEqual([]);
    declined(held, { kind: 'unknown' });
    expect(session.gaps()).toEqual([]);
    expect(await ask('viz.dispatch', held, {}, KIM)).toMatchObject({ refused: 'DECLINED' });
  });

  it('by nobody known counts for nothing', async () => {
    const { hold, ask, session } = joined();
    expect(await ask('viz.dispatch', await hold('viz.dispatch', pick('Mon')), {}, { kind: 'unknown' })).toMatchObject({ refused: 'NOBODY_KNOWN' });
    expect(session.commits('anywhere')).toEqual([]);
  });

  it('stays with its own step when two held calls have one name', async () => {
    const { hold, ask, session, entries } = joined();
    const [first, second] = [await hold('viz.dispatch', pick('Mon'), { toolCallId: 'c' }), await hold('viz.dispatch', pick('Tue', 'dots'), { toolCallId: 'c' })];
    const [one, two] = await Promise.all([ask('viz.dispatch', first, {}, KIM), ask('viz.dispatch', second, {}, { kind: 'user', id: 'Lee' })]);
    expect([one, two]).toMatchObject([{ say: { ok: true } }, { refused: 'AT_WORK' }]);
    expect(session.commits('anywhere')).toMatchObject([{ viewId: 'bars', approval: { approver: 'Kim' } }]);
    expect(entries).toMatchObject([{ approved: KIM }]);
  });

  it('beside the list reaches it without the name of the person', async () => {
    const { session, entries } = joined();
    await session.dispatch(click('Mon'), { approval: { by: 'user', approver: 'Kim' } });
    expect(entries).toMatchObject([{ approved: { kind: 'user' } }]);
    expect(JSON.stringify(entries)).not.toContain('Kim');
  });
});
