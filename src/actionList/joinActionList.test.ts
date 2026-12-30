import { describe, expect, it } from 'vitest';
import { vizAsTools } from '../agent/index.js';
import { ONLY_LOOKS } from '../agent/toolMenu/onlyLooks.js';
import { withoutFork } from '../agent/toolMenu/withoutFork.js';
import { joinActionList, type JoinActionListOptions } from './joinActionList.js';
import { click, dashboard, joined, KIM, madeUpList, pick, TWICE } from './madeUpList.coverage.helpers.js';
import { ACTIONS, LOOKS } from './tools.js';

describe('what stands in the list', () => {
  it('holds every tool: those that do something first, and then those that only look', () => {
    const { names, actions, port } = joined({ gestures: ['clear_all', 'open', 'step'], notes: true });
    const looks = ['viz.whats_here', 'viz.why', 'viz.compare'];
    expect([...actions.keys()]).toEqual([...names, ...looks]);
    expect(port.tools().map(({ name }) => name).filter((name) => !names.includes(name))).toEqual(looks);
  });

  it('has a line of its own for each tool of the longest menu', () => {
    const session = dashboard().createSession();
    const selectionHistory = () => ({ session, revision: 'v1', reader: 'agent', allows: () => true }) as const;
    const { actions } = joined({ gestures: ['clear_all', 'hover', 'open', 'rows', 'step'], notes: true, chartKinds: true, selectionHistory }, session);
    const lines = Object.fromEntries([...actions].map(([name, { does }]) => [name.slice('viz.'.length), does]));
    expect(lines).toStrictEqual(Object.fromEntries([...ACTIONS, ...LOOKS]));
    expect(new Set(LOOKS.keys())).toStrictEqual(ONLY_LOOKS); // and the menu for a model says the same of each
  });

  it('has no line that a list would cut (it keeps 300 letters), and the first look says how to look', async () => {
    for (const [name, does] of [...ACTIONS, ...LOOKS]) expect(does.length, name).toBeLessThanOrEqual(300);
    const { actions } = joined();
    const { does, looks } = actions.get('viz.whats_here')!;
    const parts = [...does.matchAll(/\((\w+)\)/g)].map(([, part]) => part!);
    expect(parts).toEqual(['views', 'activeSelections', 'analyses']);
    const seen = await looks!({});
    for (const part of parts) expect(seen).toHaveProperty(part);
  });

  it('has a short line for the list, the shape of its input, and the place that it uses', () => {
    const { actions, port } = joined({ namespace: 'left' });
    const { does, takes, reads, writes, anyTime } = actions.get('left.dispatch')!;
    expect(does.length).toBeLessThan(200);
    const { description, inputSchema } = withoutFork(port.tools().find(({ name }) => name === 'left.dispatch')!);
    expect(takes).toEqual({ description, ...inputSchema }); // so long that a list shows it only when it is asked for by name
    expect([reads, writes, anyTime]).toEqual([['left:commit'], ['left:commit'], true]);
  });

  it('stops an assistant that has not seen how the dashboard stands now, before what takes away the picks of others', () => {
    const { actions } = joined({ gestures: ['clear_all', 'open', 'step'], notes: true });
    expect([...actions].filter(([, { looks, anyTime }]) => !looks && !anyTime).map(([name]) => name)).toEqual(['viz.fork', 'viz.paths', 'viz.step', 'viz.clear_all']);
  });

  it('knows its tools under another name too', () => {
    expect(joined({ namespace: 'left', names: 'api-safe' }).names).toEqual(['v_left-dispatch', 'v_left-declare_analysis', 'v_left-fork', 'v_left-bookmark', 'v_left-paths', 'v_left-propose_chart']);
  });
});

describe('an assistant asks', () => {
  it('lands what it would land today, and the list is told once', async () => {
    const [today, now] = [dashboard().createSession(), joined()];
    const answer = await vizAsTools(today).call('viz.dispatch', pick('Mon'), { toolCallId: 'c1' });
    const told = await now.ask('viz.dispatch', pick('Mon'), { call: 'c1' });
    expect(told).toEqual({ changes: {}, say: answer });
    expect(now.session.commits('anywhere')).toEqual(today.commits('anywhere'));
    expect(now.entries).toEqual([{ action: 'viz.dispatch', by: { kind: 'agent', call: 'c1' }, input: { verb: 'select', viewId: 'bars' }, changes: { 'viz:commit': 's1', 'viz:selection:bars': 's1' } }]);
  });

  it('hears the no of the session, and the list writes nothing', async () => {
    const { ask, entries, session } = joined();
    expect(await ask('viz.dispatch', pick('Mon', 'pie'))).toMatchObject({ refused: expect.any(String), say: { ok: false } });
    expect(entries).toEqual([]);
    expect(session.gaps()).toHaveLength(1);
  });

  it('is the only one who can ask here, as the commits say that an assistant did it', async () => {
    const { ask, entries, session, hold } = joined();
    for (const kind of ['user', 'system', 'unknown'] as const) {
      expect(await ask('viz.dispatch', pick('Mon'), { kind })).toMatchObject({ refused: 'FOR_AN_ASSISTANT' });
      expect(await ask('viz.dispatch', await hold('viz.dispatch', pick('Mon')), { kind }, KIM)).toMatchObject({ refused: 'FOR_AN_ASSISTANT' });
    }
    expect([entries, session.commits('anywhere')]).toEqual([[], []]);
  });

  it('gives a call without a name one that comes once in a log, also after leaving and joining again', async () => {
    const first = joined();
    await first.ask('viz.dispatch', pick('Mon'));
    await first.ask('viz.dispatch', await first.hold('viz.dispatch', pick('Tue')));
    first.leave();
    const again = joined({}, first.session);
    await again.ask('viz.dispatch', pick('Mon'));
    expect(again.session.commits('anywhere').map(({ agentCall }) => agentCall!.toolCallId)).toEqual(['unnamed-0-1', 'unnamed-1-2', 'unnamed-2-3']);
  });

  it('lets one call of a name work at a time', async () => {
    const { ask, entries, session } = joined();
    const both = await Promise.all([ask('viz.declare_analysis', TWICE, { call: 'c', run: 'r' }), ask('viz.dispatch', pick('Mon'), { call: 'c', run: 'r' })]);
    expect(both).toMatchObject([{ say: { ok: true } }, { refused: 'AT_WORK' }]);
    expect([entries.length, session.commits('anywhere').length]).toEqual([1, 1]);
    expect(await ask('viz.dispatch', pick('Mon'), { call: 'c', run: 'r' })).toMatchObject({ say: { ok: true } });
  });

  it('leaves names on the list and nothing else, whatever else it hands in', async () => {
    const { ask, entries } = joined({ gestures: ['open'] });
    const secret = 'The secret is 42';
    await ask('viz.dispatch', { verb: 'annotate', target: 'bars', note: 'n', field: secret, viewId: secret, fields: [secret] });
    await ask('viz.dispatch', { ...pick('Mon'), slot: secret, analysisId: secret });
    await ask('viz.bookmark', { label: secret });
    await ask('viz.dispatch', { verb: 'navigate', viewId: `layout:${secret}`, field: 'focus', value: 'bars' });
    await ask('viz.open', { viewId: 'dots' });
    expect(entries.map(({ input }) => input)).toEqual([{ verb: 'annotate' }, { verb: 'select', viewId: 'bars' }, { verb: 'navigate' }, { viewId: 'dots' }, { viewId: 'dots' }]);
    expect(JSON.stringify(entries)).not.toContain('secret');
  });

  it('runs no code of the caller to find the names', async () => {
    const { ask, hold, session } = joined();
    let ran = 0;
    const trap = (from: object) => Object.defineProperty(from, 'viewId', { enumerable: true, get: () => ++ran });
    expect((await hold('viz.dispatch', trap({ verb: 'select' }))).status).toBe('refused');
    expect(await ask('viz.dispatch', trap({ verb: 'select' }))).toHaveProperty('refused');
    const locked = new Proxy({}, { getOwnPropertyDescriptor() { throw new Error('no'); } });
    expect(await ask('viz.dispatch', locked)).toHaveProperty('refused');
    expect([ran, session.commits('anywhere').length]).toEqual([0, 0]);
  });

  it('keeps the words of a fault out of the list, and hands the fault itself to the page', async () => {
    const session = dashboard().createSession(), heard: unknown[] = [], fault = new Error('bad column: patient Smith');
    const { ask } = joined({ onFault: (one) => { heard.push(one); throw new Error('the page broke'); } }, session);
    Object.defineProperty(session, 'dispatch', { value: () => Promise.reject(fault) });
    await expect(ask('viz.dispatch', pick('Mon'))).rejects.toMatchObject({ message: 'The call broke off.', cause: fault });
    expect(heard).toEqual([fault]);
  });

  it('hears of a look that breaks off the same as of an act', async () => {
    const session = dashboard().createSession(), heard: unknown[] = [], fault = new Error('bad column: patient Smith');
    const { actions } = joined({ onFault: (one) => heard.push(one) }, session);
    Object.defineProperty(session, 'overview', { value: () => Promise.reject(fault) });
    await expect(actions.get('viz.whats_here')!.looks!({})).rejects.toMatchObject({ message: 'The call broke off.', cause: fault });
    expect(heard).toEqual([fault]);
  });
});

describe('a person clicks', () => {
  it('is heard without the list, by names alone', async () => {
    const { session, entries } = joined();
    await session.dispatch(click('Mon'));
    await session.dispatch(click(null));
    expect(entries.map(({ by, input }) => [by, input])).toEqual([
      [{ kind: 'user' }, { verb: 'select', viewId: 'bars' }],
      [{ kind: 'user' }, { verb: 'select', viewId: 'bars' }],
    ]);
    expect(entries[1]!.changes).toEqual({ 'viz:commit': 's2', 'viz:selection:bars': undefined });
    expect(JSON.stringify(entries)).not.toContain('Mon');
  });

  it('keeps the order of the log when the page is told late', async () => {
    const session = Object.defineProperty(dashboard().createSession(), 'onSessionChange', { value: undefined });
    const { ask, entries } = joined({}, session);
    await session.dispatch(click('Mon'));
    const asked = ask('viz.dispatch', pick('Tue', 'dots'), { call: 'c1' });
    await asked;
    await session.dispatch(click('Tue'));
    await ask('viz.dispatch', pick('Mon', 'dots'), { call: 'c2' });
    expect(entries.map(({ by, changes }) => [by.call, changes['viz:commit']])).toEqual([[undefined, 's1'], ['c1', 's2'], [undefined, 's3'], ['c2', 's4']]);
  });

  it('leaves out what has no name of its own, such as a layout or a proposed chart', async () => {
    const { session, entries, port } = joined();
    await session.dispatch({ verb: 'navigate', viewId: 'layout:my own words', field: 'focus', value: 'bars', cause: click('Mon').cause });
    await session.dispatch(click('Mon'));
    const [x, y] = [{ field: 'day', type: 'nominal' }, { field: 'cups', type: 'quantitative' }];
    await port.call('viz.propose_chart', { id: 'mine', spec: { mark: 'bar', encoding: { x, y } }, rationale: 'a look' });
    expect(entries.map(({ input }) => input)).toEqual([{ verb: 'navigate' }, { verb: 'select', viewId: 'bars' }, {}, {}]);
    expect(session.commits('anywhere')).toHaveLength(4);
  });

  it('is not mixed up with an assistant that comes in by the door of Viz itself', async () => {
    const { port, entries } = joined();
    await port.call('viz.dispatch', pick('Mon'), { toolCallId: 'beside', runId: 'r' });
    expect(entries.map(({ by }) => by)).toEqual([{ kind: 'agent', call: 'beside', run: 'r' }]);
  });
});

describe('back in time', () => {
  async function twice(options?: JoinActionListOptions) {
    const all = joined(options);
    await all.session.dispatch(click('Mon'));
    await all.session.dispatch(click('Tue', 'dots'));
    all.entries.length = 0;
    return all;
  }
  const BACK = { 'viz:commit': 's1', 'viz:selection:dots': undefined };

  it('is heard with what stands there, and nobody knows who went', async () => {
    const { session, entries } = await twice();
    session.seek('s1');
    session.seek('s1');
    await session.dispatch(click('Tue'));
    expect(entries).toStrictEqual([
      { action: 'viz.dispatch', by: { kind: 'unknown' }, input: { verb: 'seek', to: 's1' }, changes: BACK },
      { action: 'viz.dispatch', by: { kind: 'user' }, input: { verb: 'select', viewId: 'bars' }, changes: { 'viz:commit': 's3', 'viz:selection:bars': 's3' } },
    ]);
  });

  it('comes before the click that follows, also when the page is told of both at once', async () => {
    const session = Object.defineProperty(dashboard().createSession(), 'onSessionChange', { value: undefined });
    await session.dispatch(click('Mon'));
    await session.dispatch(click('Tue', 'dots'));
    const { entries, leave } = joined({}, session);
    entries.length = 0;
    session.seek('s1');
    await session.dispatch(click('Tue'));
    leave();
    expect(entries.map(({ by, changes }) => [by.kind, changes])).toStrictEqual([['unknown', BACK], ['user', { 'viz:commit': 's3', 'viz:selection:bars': 's3' }]]);
  });

  it('and forward again gives back what stood there', async () => {
    const { session, entries } = await twice();
    session.seek('s1');
    await Promise.resolve();
    session.seek('s2');
    await Promise.resolve();
    expect(entries.map(({ changes }) => changes)).toStrictEqual([BACK, { 'viz:commit': 's2', 'viz:selection:dots': 's2' }]);
  });

  it('belongs to the assistant that asked for it in the list', async () => {
    const { session, entries, ask } = await twice({ gestures: ['step'] });
    session.seek('s1'); // somebody else, a moment before
    await ask('viz.step', { to: 's2' }, { call: 'c1' });
    await ask('viz.paths', { action: 'new', commitId: 's1' }, { call: 'c2' });
    await ask('viz.fork', { fromCommitId: 's2' }, { call: 'c3' });
    expect(entries.map(({ action, by, changes }) => [action, by.call ?? by.kind, changes['viz:commit']])).toStrictEqual([['viz.dispatch', 'unknown', 's1'], ['viz.step', 'c1', 's2'], ['viz.paths', 'c2', 's1'], ['viz.fork', 'c3', 's2']]);
  });

  it('of somebody else is never the assistant\'s, also in a list that does not look first', async () => {
    const { session, entries, actions } = await twice({ gestures: ['step'] });
    const own: unknown[] = [];
    session.seek('s1');
    await actions.get('viz.step')!.run({ to: 's2' }, { id: 'one', by: { kind: 'agent' }, landed: (changes) => own.push(changes['viz:commit']) });
    expect([entries.map(({ by, changes }) => [by.kind, changes['viz:commit']]), own]).toStrictEqual([[['unknown', 's1']], ['s2']]);
  });

  it('belongs to a held call too, once it lands', async () => {
    const { entries, ask, hold } = await twice({ gestures: ['step'] });
    await ask('viz.step', await hold('viz.step', { to: 'back' }, { toolCallId: 'c1' }), { call: 'c1' });
    expect(entries).toStrictEqual([{ action: 'viz.step', by: { kind: 'agent', call: 'c1' }, input: { to: 'back' }, changes: BACK }]);
  });
});

describe('a list that breaks', () => {
  /** Joined to a list whose words can be made to throw. */
  function breaking() {
    const all = madeUpList(), broken = { now: false }, session = dashboard().createSession();
    const maybe = (does: () => void) => () => { if (broken.now) throw new Error('list broke'); does(); };
    const list: typeof all.list = {
      ...all.list,
      add: (name, action) => ({ remove: maybe(all.list.add(name, action).remove) }),
      listen(look) {
        const { heard, stop } = all.list.listen(look);
        return { heard: maybe(heard), stop: maybe(stop) };
      },
    };
    return { session, broken, ...all, ...joinActionList(session, list) };
  }

  it('takes no answer away, blocks no name, and hears later what it missed', async () => {
    const { ask, broken, entries, session } = breaking();
    broken.now = true;
    await session.dispatch(click('Tue'));
    expect(await ask('viz.dispatch', pick('Mon'), { call: 'c' })).toMatchObject({ say: { ok: true } });
    broken.now = false;
    expect(await ask('viz.dispatch', pick('Tue'), { call: 'c' })).toMatchObject({ say: { ok: true } });
    expect(entries.map(({ changes }) => changes['viz:commit'])).toEqual(['s1', 's2', 's3']);
  });

  it('cannot keep the page from leaving', async () => {
    const { leave, broken } = breaking();
    broken.now = true;
    expect(leave).not.toThrow();
  });

  it('gives nobody the way that a person went, when it did not look', async () => {
    const { actions, broken, session } = breaking();
    await session.dispatch(click('Mon'));
    await session.dispatch(click('Tue'));
    broken.now = true;
    session.seek('s1');
    const own: unknown[] = [];
    await actions.get('viz.dispatch')!.run({ verb: 'fly' }, { id: 'one', by: { kind: 'agent' }, landed: (changes) => own.push(changes) });
    expect(own).toEqual([]);
  });
});

describe('beginning and end', () => {
  it('has one place for each session, and frees it again', () => {
    const { list } = madeUpList(), [one, two] = [dashboard().createSession(), dashboard().createSession()];
    const first = joinActionList(one, list);
    expect(() => joinActionList(one, list, { namespace: 'other' })).toThrow('in this list already');
    expect(() => joinActionList(two, list)).toThrow('Another session stands in this list under "viz"');
    expect(() => joinActionList(two, list, { names: 'api-safe' })).toThrow('under "viz"');
    joinActionList(two, list, { namespace: 'left one' });
    first.leave();
    const third = dashboard().createSession();
    expect(() => joinActionList(third, list, { namespace: 'left_one' })).toThrow('under "left_one.dispatch"');
    joinActionList(third, list);
    first.leave(); // once is enough: the place belongs to the third now
    expect(() => joinActionList(one, list)).toThrow('under "viz"');
  });

  it('is not half begun when the list takes only some of the actions', async () => {
    const { list, actions, listens, entries, ends } = madeUpList(), session = dashboard().createSession();
    const picky: typeof list = { ...list, add: (name, action) => { if (name === 'viz.paths') throw new Error('not now'); return list.add(name, action); } };
    expect(() => joinActionList(session, picky)).toThrow('not now');
    await session.dispatch(click('Mon'));
    expect(() => joinActionList(session, picky)).toThrow('not now'); // also with something to tell
    expect([actions.size, listens(), entries.length, ends.length]).toEqual([0, false, 0, 0]);
    picky.add = list.add;
    expect(joinActionList(session, picky).names).toContain('viz.paths');
  });

  it('writes one line for a saved session that is opened', async () => {
    const before = dashboard().createSession();
    await before.dispatch(click('Mon'));
    await before.dispatch(click('Mon', 'dots'));
    const { session, entries } = joined();
    await session.replay(before.commits('anywhere'));
    await session.dispatch(click('Tue'));
    expect(entries.map(({ by, changes }) => [by.kind, changes])).toEqual([
      ['unknown', { 'viz:commit': 's2', 'viz:selection:bars': 's1', 'viz:selection:dots': 's2' }],
      ['user', { 'viz:commit': 's3', 'viz:selection:bars': 's3' }],
    ]);
  });

  it('writes one line for what was there before, with all that stands there', async () => {
    const session = dashboard().createSession();
    await session.dispatch(click('Mon'));
    await session.dispatch(click('Mon', 'dots'));
    await session.dispatch(click(null));
    const { entries, ends } = joined({}, session);
    await session.dispatch(click('Tue', 'dots'));
    expect([...ends, ...entries]).toStrictEqual([
      { action: 'joined', by: { kind: 'unknown' }, input: undefined, changes: { 'viz:commit': 's3', 'viz:selection:bars': undefined, 'viz:selection:dots': 's2' } },
      { action: 'viz.dispatch', by: { kind: 'user' }, input: { verb: 'select', viewId: 'dots' }, changes: { 'viz:commit': 's4', 'viz:selection:dots': 's4' } },
    ]);
  });

  it('tells a list that comes back what was taken away meanwhile', async () => {
    const { session, list, ends, leave } = joined();
    await session.dispatch(click('Mon'));
    leave();
    await session.dispatch(click(null));
    joinActionList(session, list);
    expect(ends.at(-1)!.changes).toStrictEqual({ 'viz:commit': 's2', 'viz:selection:bars': undefined });
  });

  it('tells a list that joins while a saved session is opening the same at its end', async () => {
    const before = dashboard().createSession();
    for (const [at, day] of ['Mon', 'Tue'].entries()) {
      await before.dispatch(click(day, at ? 'dots' : 'bars'));
      await before.declareAnalysis(`twice${at}`, { def: { ...TWICE.def, name: `twice${at}` }, cause: click(day).cause });
    }
    const session = dashboard().createSession();
    const opening = session.replay(before.commits('anywhere'));
    while (session.commits('anywhere').length < 2) await Promise.resolve();
    const { entries, ends } = joined({}, session);
    expect(ends).toEqual([]);
    await opening;
    await new Promise(setImmediate);
    expect([entries, ends]).toMatchObject([[], [{ action: 'joined', changes: { 'viz:commit': 's4', 'viz:selection:bars': 's1', 'viz:selection:dots': 's3' } }]]);
  });

  it('says where an opened session ends, and not where it passed by, whatever else is heard meanwhile', async () => {
    const before = dashboard().createSession();
    for (const [at, day] of ['Mon', 'Tue', 'Mon'].entries()) {
      await before.dispatch(click(day));
      await before.declareAnalysis(`twice${at}`, { def: { ...TWICE.def, name: `twice${at}` }, cause: click(day).cause });
    }
    const { session, entries } = joined();
    let [isOpen, marks] = [false, 0];
    const opening = session.replay(before.commits('anywhere')).then(() => (isOpen = true));
    for (; !isOpen; await Promise.resolve()) session.bookmark(`mark ${marks++}`);
    await opening;
    await new Promise(setImmediate);
    expect(marks).toBeGreaterThan(5);
    expect(entries.map(({ input }) => input)).toEqual([{ verb: 'seek', to: 's6' }]);
  });

  it('leaves the list and the session as they were', async () => {
    const { leave, actions, listens, session, entries } = joined();
    leave();
    await session.dispatch(click('Mon'));
    expect([actions.size, listens(), entries.length, session.commits('anywhere').length]).toEqual([0, false, 0, 1]);
  });
});
