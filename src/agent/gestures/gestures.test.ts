/**
 * THE GESTURE TOOLS — each one's answers and refusals, and the prepare laws they keep.
 *
 *  - Menu: with no option the menu keeps its bytes; with each option its digest is pinned; the order is fixed.
 *  - Case tables: every answer and every refusal of `step`, `clear_all`, `open`, `rows` and `hover`.
 *  - Twin sessions: `port.call` against the session's own door called directly (`seek`, `clearAllActions` +
 *    `dispatch`, the layout notes) leaves both sessions alike, for step, clear_all and open.
 *  - P1/P2/P3: `call` is prepare then land; prepare lands nothing; land lands once.
 *  - `shows`: frozen, equal to what lands, never with `act`.
 *  - Edit after prepare (generated): every field of the arguments and the context replaced by another call's
 *    changes nothing that lands.
 */
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, vizToolDescriptors, vizToolNames } from '../index.js';
import type { VizPrepared, VizShowing, VizToolCallContext, VizToolResult } from '../index.js';
import { clearAllActions, stepBackTarget, stepForwardTarget, type DispatchAction, type InteractionSession } from '../../session/index.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { GESTURE_TOOLS, gestureDescriptors, type VizGestureTool } from './menu.js';

const fresh = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession();
const ALL: VizGestureTool[] = ['step', 'clear_all', 'rows', 'open', 'hover'];
const portOf = (session: InteractionSession, gestures: readonly VizGestureTool[] = ALL) => vizAsTools(session, { gestures });
const digest = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const stateOf = (session: InteractionSession): string => JSON.stringify({
  commits: session.commits('anywhere'), gaps: session.gaps(), cursor: session.cursor(), head: session.head,
  bookmarks: session.bookmarks(), paths: session.paths({ includeArchived: true }), ledger: session.ledger(),
});
const ready = (p: VizPrepared): Extract<VizPrepared, { status: 'ready' }> => {
  if (p.status !== 'ready') throw new Error(`expected a ready call, got ${JSON.stringify(p)}`);
  return p;
};

const FORMAL = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };
const MID = { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] };
const CELL = { verb: 'select', viewId: 'scatter', fields: ['price', 'rating'], values: [[50, 70], [1, 2]] };

/** Two selections in force: a pick on the bar, a range on the scatter (commits s1, s2). */
async function twoSelections(session: InteractionSession): Promise<void> {
  const port = vizAsTools(session);
  await port.call('viz.dispatch', FORMAL);
  await port.call('viz.dispatch', MID);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-02T03:04:05Z'));
});
afterEach(() => vi.useRealTimers());

describe('the menu', () => {
  it('a port that asks for no gesture keeps the bytes it had', () => {
    expect(digest(vizToolDescriptors())).toBe('e69ad2cfa04890dd43d9e6c1c0e8c098dfcfab39e00d9e708a305aa6d079654c');
    expect(vizToolDescriptors({ gestures: [] })).toEqual(vizToolDescriptors());
    expect(vizAsTools(fresh(), { gestures: [] }).tools()).toEqual(vizToolDescriptors());
  });

  it('each gesture tool is listed after every other tool, in one order, whatever order the host names them in', () => {
    const names = vizAsTools(fresh(), { chartKinds: true, gestures: ['hover', 'step', 'open', 'rows', 'clear_all'] }).tools().map((t) => t.name);
    expect(names.slice(-6)).toEqual(['viz.chart_kinds', 'viz.step', 'viz.clear_all', 'viz.rows', 'viz.open', 'viz.hover']);
    expect(GESTURE_TOOLS).toEqual(ALL);
  });

  it('pins the digest of the menu with each tool alone, and with all of them', () => {
    const pinned = Object.fromEntries([...ALL.map((g) => [g, digest(vizToolDescriptors({ gestures: [g] }))]), ['all', digest(vizToolDescriptors({ gestures: ALL }))]]);
    expect(pinned).toMatchInlineSnapshot(`
      {
        "all": "068c2421aecf0b68ee333c68744f2fe1fd45c16867985c44caf0beb56f3cc945",
        "clear_all": "2eeec27bd14680217a9681791ca90eaf0f41a7cbd3bbe0479ade02ad81d08e71",
        "hover": "723a82672bd3d029ca237286e6b70822474c3f026000a9a23d99922fdb5796a1",
        "open": "3bf6e13954a90e3141185802dc2db820cad8d68707171f08dc178c1a8b88ca88",
        "rows": "c3b429f166d4fd3261bc0a8e98d9943652efa63d9f96d3ef47fd7dc32dc8688f",
        "step": "5ecc4a7059ab536900e038b01f4074ff92605d4a3cda2724c21df5cf0f5f90cf",
      }
    `);
    for (const g of ALL) expect(vizAsTools(fresh(), { gestures: [g] }).tools()).toEqual(vizToolDescriptors({ gestures: [g] }));
  });

  it('a host that names something that is not a gesture tool is refused when the port is built', () => {
    expect(() => vizAsTools(fresh(), { gestures: ['zoom' as VizGestureTool] })).toThrow('gestures names "zoom", which is not a gesture tool — the gesture tools are step, clear_all, rows, open, hover');
    expect(() => gestureDescriptors('step' as unknown as VizGestureTool[])).toThrow('gestures must be a list of tool names');
  });

  it('api-safe names and namespaces map the gesture tools too; a tool not asked for is UNKNOWN_TOOL', async () => {
    const names = vizToolNames({ namespace: 'desk', style: 'api-safe', gestures: ['step'] });
    const port = vizAsTools(fresh(), { namespace: 'desk', names: 'api-safe', gestures: ['step'] });
    expect(await port.call(names.encode('desk.step'), { to: 'back' })).toMatchObject({ ok: false, reason: 'NO_STEP' });
    expect(await vizAsTools(fresh(), { gestures: ['rows'] }).call('viz.step', { to: 'back' })).toMatchObject({ ok: false, reason: 'UNKNOWN_TOOL' });
  });

  it('a gesture tool takes only the arguments it lists', async () => {
    expect(await portOf(fresh()).call('viz.clear_all', { viewId: 'bar' })).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
  });
});

describe('step', () => {
  it('answers where the cursor is and the steps that remain; nothing to step to is a sentence that files nothing', async () => {
    const s = fresh();
    const port = portOf(s);
    expect(await port.call('viz.step', { to: 'back' })).toEqual({ ok: false, reason: 'NO_STEP', detail: 'there is no step back: nothing has been done yet', cursor: null, back: null, forward: null });
    expect(await port.call('viz.step', { to: 'forward' })).toEqual({ ok: false, reason: 'NO_STEP', detail: 'there is no step forward: nothing has been done yet', cursor: null, back: null, forward: null });
    await twoSelections(s);
    expect(await port.call('viz.step', { to: 'forward' })).toEqual({ ok: false, reason: 'NO_STEP', detail: 'there is no step forward: the cursor is at the last commit of its path', cursor: 's2', back: 's1', forward: null });
    expect(await port.call('viz.step', { to: 'back' })).toEqual({ ok: true, cursor: 's1', back: null, forward: 's2' });
    expect(await port.call('viz.step', { to: 'back' })).toEqual({ ok: false, reason: 'NO_STEP', detail: 'there is no step back: the cursor is at the first commit', cursor: 's1', back: null, forward: 's2' });
    expect(await port.call('viz.step', { to: 'forward' })).toEqual({ ok: true, cursor: 's2', back: 's1', forward: null });
    expect(await port.call('viz.step', { to: 's1' })).toEqual({ ok: true, cursor: 's1', back: null, forward: 's2' });
    expect(s.gaps()).toEqual([]);
  });

  it('a commit id nothing answers to files the gap seek files today; a malformed `to` is refused at prepare', async () => {
    const s = fresh();
    const port = portOf(s);
    expect(await port.call('viz.step', { to: 'nowhere' })).toEqual({ ok: false, gap: s.gaps()[0] });
    expect(s.gaps()).toMatchObject([{ code: 'guard-failed', op: 'seek', detail: 'no commit "nowhere" to seek to' }]);
    for (const to of [undefined, '', 5]) {
      expect(await port.prepare('viz.step', to === undefined ? {} : { to })).toEqual({ status: 'refused', result: { ok: false, reason: 'PAYLOAD_INVALID', detail: 'step requires to: "back", "forward", or the id of a commit' } });
    }
  });

  it('shows the commit it moves to; the land seeks that commit, read at prepare', async () => {
    const s = fresh();
    await twoSelections(s);
    const port = portOf(s);
    const back = ready(await port.prepare('viz.step', { to: 'back' }));
    expect(back.shows).toEqual([{ kind: 'step', to: 's1', direction: 'back' }]);
    expect('act' in back).toBe(false);
    expect(ready(await port.prepare('viz.step', { to: 's2' })).shows).toEqual([{ kind: 'step', to: 's2', direction: 'to' }]);
    s.seek('s1');
    expect(ready(await port.prepare('viz.step', { to: 'forward' })).shows).toEqual([{ kind: 'step', to: 's2', direction: 'forward' }]);
    // prepared at s1 to go forward, landed after a move to s2: it seeks the commit it showed
    const forward = ready(await port.prepare('viz.step', { to: 'forward' }));
    s.seek('s2');
    expect(await forward.land()).toEqual({ ok: true, cursor: 's2', back: 's1', forward: null });
  });

  it('twin sessions: the tool and `seek(stepBackTarget(…), agent, { agentCall })` called directly leave the sessions alike', async () => {
    const [a, b] = [fresh(), fresh()];
    await twoSelections(a);
    await twoSelections(b);
    const context: VizToolCallContext = { toolCallId: 'call-1', runId: 'run-1' };
    await portOf(a).call('viz.step', { to: 'back' }, context);
    b.seek(stepBackTarget(b.log.records, b.cursor())!, 'agent', { agentCall: { toolCallId: 'call-1', runId: 'run-1' } });
    expect(stateOf(a)).toBe(stateOf(b));
    await portOf(a).call('viz.step', { to: 'forward' }, context);
    b.seek(stepForwardTarget(b.log.records, b.cursor(), b.head)!, 'agent', { agentCall: { toolCallId: 'call-1', runId: 'run-1' } });
    expect(stateOf(a)).toBe(stateOf(b));
  });
});

describe('clear_all', () => {
  it('nothing in force answers ok with an empty list and lands nothing', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    expect(prepared.shows).toEqual([]);
    expect(await prepared.land()).toEqual({ ok: true, cleared: [] });
    expect(s.commits('anywhere')).toEqual([]);
  });

  it('clears every selection in force as one group, and lists what it cleared', async () => {
    const s = fresh();
    await twoSelections(s);
    await vizAsTools(s).call('viz.dispatch', { verb: 'select', viewId: 'cluster', field: 'category', values: ['Party', 'Work'] });
    expect(await portOf(s).call('viz.clear_all', {})).toEqual({
      ok: true, correlationId: 'clear-all#3',
      cleared: [{ viewId: 'bar', commit: 's4' }, { viewId: 'scatter', commit: 's5' }, { viewId: 'cluster', commit: 's6' }],
    });
    const records = s.log.records.slice(3);
    expect(records.map((r) => [r.viewId, r.value, r.correlationId, r.cause.intent])).toEqual([
      ['bar', null, 'clear-all#3', 'clear all'], ['scatter', null, 'clear-all#3', 'clear all'], ['cluster', null, 'clear-all#3', 'clear all'],
    ]);
    expect((await s.overview()).activeSelections).toEqual([]);
  });

  it('one selection is one step with no group of its own; the host\'s turn label is the group when it gives one', async () => {
    const s = fresh();
    await vizAsTools(s).call('viz.dispatch', CELL);
    expect(await portOf(s).call('viz.clear_all', { intent: 'start over' })).toEqual({ ok: true, cleared: [{ viewId: 'scatter', commit: 's2' }] });
    expect(s.log.records[1]).toMatchObject({ value: null, cause: { intent: 'start over' } });
    expect('correlationId' in s.log.records[1]!).toBe(false);
    await twoSelections(s);
    expect(await portOf(s).call('viz.clear_all', {}, { toolCallId: 'c', correlationId: 'turn-3' })).toMatchObject({ ok: true, correlationId: 'turn-3' });
    expect(s.log.records.slice(-2).map((r) => r.correlationId)).toEqual(['turn-3', 'turn-3']);
  });

  it('a clear the session refuses is listed under refused; every other one is still cleared', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    const dispatch = s.dispatch.bind(s);
    vi.spyOn(s, 'dispatch').mockImplementationOnce(async (act) => ({ ok: false, verb: act.verb, intent: 'mandatory-analytical', rejection: { code: 'guard-failed', op: 'select', detail: 'refused', ts: 0 } }) as never)
      .mockImplementation(dispatch);
    expect(await prepared.land()).toEqual({
      ok: false, correlationId: 'clear-all#2', cleared: [{ viewId: 'scatter', commit: 's3' }],
      refused: [{ viewId: 'bar', gap: { code: 'guard-failed', op: 'select', detail: 'refused', ts: 0 } }],
    });
  });

  it('shows each clear as an act, frozen, equal to what the session receives', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    expect(Object.isFrozen(prepared.shows)).toBe(true);
    expect(Object.isFrozen((prepared.shows![0] as { act: object }).act)).toBe(true);
    const seen = vi.spyOn(s, 'dispatch');
    await prepared.land();
    expect(seen.mock.calls.map((c) => c[0])).toEqual(prepared.shows!.map((item) => (item as Extract<VizShowing, { kind: 'act' }>).act));
  });

  it('twin sessions: the tool and `clearAllActions` dispatched directly leave the sessions alike', async () => {
    const [a, b] = [fresh(), fresh()];
    for (const s of [a, b]) {
      await twoSelections(s);
      await vizAsTools(s).call('viz.dispatch', CELL);
    }
    await portOf(a).call('viz.clear_all', {}, { toolCallId: 'call-1', runId: 'run-1' });
    const cause = { requestedBy: 'agent', computedBy: 'agent', intent: 'clear all' } as const;
    for (const act of clearAllActions((await b.overview()).activeSelections, cause, `clear-all#${b.log.records.length}`)) {
      await b.dispatch(act, { as: 'agent', agentCall: { toolCallId: 'call-1', runId: 'run-1' } });
    }
    expect(stateOf(a)).toBe(stateOf(b));
  });
});

describe('open', () => {
  it('lands the focus preset and the view as one group; then only what moves; a view already in front lands nothing', async () => {
    const s = fresh();
    const port = portOf(s);
    expect(await port.call('viz.open', { viewId: 'bar' })).toEqual({ ok: true, front: 'bar', landed: ['s1', 's2'] });
    expect(s.log.records.map((r) => [r.viewId, r.field, r.value, r.correlationId, r.cause.intent])).toEqual([
      ['layout:dashboard', 'preset', 'focus', 'open#0', 'layout = focus'],
      ['layout:dashboard', 'focus', 'bar', 'open#0', 'layout = focus on bar'],
    ]);
    expect(await port.call('viz.open', { viewId: 'scatter', intent: 'look at prices' })).toEqual({ ok: true, front: 'scatter', landed: ['s3'] });
    expect(s.log.records[2]).toMatchObject({ field: 'focus', value: 'scatter', cause: { intent: 'look at prices' } });
    expect('correlationId' in s.log.records[2]!).toBe(false);
    expect(await port.call('viz.open', { viewId: 'scatter' })).toEqual({ ok: true, front: 'scatter', landed: [] });
    expect((await s.overview()).layouts).toEqual({ dashboard: { preset: 'focus', focus: 'scatter' } });
  });

  it('an unknown view is refused with the closest views, and files nothing; a layer is not a view to open', async () => {
    const s = fresh();
    const port = portOf(s);
    expect(await port.call('viz.open', { viewId: 'scater' })).toEqual({ ok: false, reason: 'UNKNOWN_VIEW', detail: 'no declared view "scater"', nearest: [{ viewId: 'scatter', label: 'Price × rating' }] });
    expect(await port.call('viz.open', { viewId: 'zzzzzz' })).toEqual({ ok: false, reason: 'UNKNOWN_VIEW', detail: 'no declared view "zzzzzz"' });
    expect(await port.call('viz.open', {})).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'open requires a string viewId' });
    expect(s.gaps()).toEqual([]);
  });

  it('a note the session refuses stops the opening, and says what landed before it', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.open', { viewId: 'bar' }));
    const dispatch = s.dispatch.bind(s);
    vi.spyOn(s, 'dispatch').mockImplementationOnce(dispatch).mockImplementationOnce(async (act) => ({ ok: false, verb: act.verb, intent: 'mandatory-analytical', rejection: { code: 'guard-failed', op: 'navigate', detail: 'no', ts: 0 } }) as never);
    expect(await prepared.land()).toEqual({ ok: false, gap: { code: 'guard-failed', op: 'navigate', detail: 'no', ts: 0 }, landed: ['s1'] });
    const other = fresh();
    const first = ready(await portOf(other).prepare('viz.open', { viewId: 'bar' }));
    vi.spyOn(other, 'dispatch').mockImplementationOnce(async (act) => ({ ok: false, verb: act.verb, intent: 'mandatory-analytical', rejection: { code: 'guard-failed', op: 'navigate', detail: 'no', ts: 0 } }) as never);
    expect(await first.land()).toEqual({ ok: false, gap: { code: 'guard-failed', op: 'navigate', detail: 'no', ts: 0 } });
  });

  it('twin sessions: the tool and the two layout notes dispatched directly leave the sessions alike', async () => {
    const [a, b] = [fresh(), fresh()];
    await portOf(a).call('viz.open', { viewId: 'bar' }, { toolCallId: 'call-1', runId: 'run-1' });
    const cause = (intent: string) => ({ requestedBy: 'agent', computedBy: 'agent', intent }) as const;
    const notes: DispatchAction[] = [
      { verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus', cause: cause('layout = focus'), correlationId: 'open#0' },
      { verb: 'navigate', viewId: 'layout:dashboard', field: 'focus', value: 'bar', cause: cause('layout = focus on bar'), correlationId: 'open#0' },
    ];
    for (const n of notes) await b.dispatch(n, { as: 'agent', agentCall: { toolCallId: 'call-1', runId: 'run-1' } });
    expect(stateOf(a)).toBe(stateOf(b));
  });
});

describe('P1, P2, P3 — one path, nothing at prepare, land once', () => {
  const CALLS: readonly (readonly [string, Record<string, unknown>])[] = [
    ['viz.step', { to: 'back' }], ['viz.step', { to: 'forward' }], ['viz.step', { to: 's1' }], ['viz.step', { to: 'ghost' }],
    ['viz.clear_all', {}], ['viz.open', { viewId: 'bar' }], ['viz.open', { viewId: 'barr' }],
    ['viz.rows', { viewId: 'bar', limit: 3 }], ['viz.rows', { table: 'nope' }],
    ['viz.hover', { viewId: 'bar', field: 'category', value: 'Party' }], ['viz.hover', { viewId: null }], ['viz.hover', { viewId: 'bar', field: 'price', value: 1 }],
  ];

  it('every call answers alike through `call` and through prepare + land, and leaves the sessions alike', async () => {
    const [a, b] = [fresh(), fresh()];
    await twoSelections(a);
    await twoSelections(b);
    for (const [name, args] of CALLS) {
      const viaCall = await portOf(a).call(name, args);
      const prepared = await portOf(b).prepare(name, args);
      const viaPrepare = prepared.status === 'ready' ? await prepared.land() : prepared.result;
      expect(JSON.stringify(viaPrepare), name).toBe(JSON.stringify(viaCall));
      expect(stateOf(b)).toBe(stateOf(a));
    }
  });

  it('a prepare lands nothing, and a land lands once', async () => {
    const s = fresh();
    await twoSelections(s);
    const before = stateOf(s);
    const prepared = await Promise.all(CALLS.map(([name, args]) => portOf(s).prepare(name, args)));
    expect(stateOf(s)).toBe(before);
    const clear = ready(prepared[4]!);
    const first = clear.land();
    expect(clear.land()).toBe(first);
    await first;
    expect(s.log.records).toHaveLength(4);
    expect(prepared.every((p) => Object.isFrozen(p))).toBe(true);
  });
});

/** A small seeded generator: the same run every time, many calls each run. */
function generator(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return state / 2 ** 31;
  };
}

describe('an edit after prepare changes nothing that lands (generated)', () => {
  const CHOICES: readonly (readonly [string, () => Record<string, unknown>])[] = [
    ['viz.step', () => ({ to: 'back' })],
    ['viz.step', () => ({ to: 's1' })],
    ['viz.clear_all', () => ({ intent: 'tidy' })],
    ['viz.open', () => ({ viewId: 'scatter' })],
    ['viz.rows', () => ({ viewId: 'scatter', sort: { field: 'price', order: 'asc' }, limit: 2 })],
    ['viz.hover', () => ({ viewId: 'bar', field: 'category', value: 'Work' })],
  ];

  it('every field of the arguments and the context replaced by another call\'s: what lands is what the untouched call lands', async () => {
    const next = generator(7);
    for (let run = 0; run < 24; run++) {
      const [name, make] = CHOICES[Math.floor(next() * CHOICES.length)]!;
      const [, other] = CHOICES[Math.floor(next() * CHOICES.length)]!;
      const [edited, untouched] = [fresh(), fresh()];
      for (const s of [edited, untouched]) await twoSelections(s);
      const sent = make();
      const context: Record<string, unknown> = { toolCallId: 'call-1', correlationId: 'turn' };
      const prepared = await portOf(edited).prepare(name, sent, context as unknown as VizToolCallContext);
      for (const key of Object.keys(sent)) delete sent[key];
      Object.assign(sent, other());
      context['toolCallId'] = 'changed';
      context['correlationId'] = 'changed';
      const got: VizToolResult = prepared.status === 'ready' ? await prepared.land() : prepared.result;
      const want = await portOf(untouched).call(name, make(), { toolCallId: 'call-1', correlationId: 'turn' });
      expect(JSON.stringify(got), `${run}: ${name}`).toBe(JSON.stringify(want));
      expect(stateOf(edited)).toBe(stateOf(untouched));
    }
  });
});
