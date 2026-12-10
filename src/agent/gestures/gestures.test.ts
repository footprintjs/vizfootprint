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
 *  - G1–G3: each step is sent with the position it expects and the session judges it at the commit; a moved
 *    one stops the call (`POSITION_MOVED`, only this call's own commits claimed); the group id is made at the
 *    land; a session that requires an offer is answered; no queue holds a later or re-entrant call.
 *  - F4, F9: arguments of the wrong shape are refusals; duplicate names throw; a non-text intent is no intent;
 *    the dashboard layout identity has one owner.
 */
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, vizToolDescriptors, vizToolNames } from '../index.js';
import type { VizPrepared, VizShowing, VizToolCallContext, VizToolResult } from '../index.js';
import { clearAllActions, stepBackTarget, stepForwardTarget, type DispatchAction, type InteractionSession } from '../../session/index.js';
import { DASHBOARD_LAYOUT } from '../../def/index.js';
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
    expect(digest(vizToolDescriptors())).toBe('94ce7134511d47d109c7dafb4462195edb5058308f8071b9a13ab373400d8b96');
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
        "all": "92cac5b2a63c8edf4d5b47d0648bd16ee4c8cca9f9887b5bbc7d451750edac1b",
        "clear_all": "749ec6a02629ae2b5cc6b7ff3ebbc55bc178362499a11ca1657e3c7757931ed3",
        "hover": "c38f91f84722440830a7728f2ff7cf6d25f2a5da6d81ca56153433cc026df04f",
        "open": "3072d55ed36eba51d41369fc7bb42301400ae5143f1928f7021aa3bfbe1a9e93",
        "rows": "a3a0a927363d59666e58b15afc0c0ade358ae293eee62fc36c50abaeacee9f56",
        "step": "42cd9600e868b889bc48243abcbe2cd41565ca625f6f6d07a3c5c7ac370dd07a",
      }
    `);
    for (const g of ALL) expect(vizAsTools(fresh(), { gestures: [g] }).tools()).toEqual(vizToolDescriptors({ gestures: [g] }));
  });

  it('beside `meanings`: each option alone keeps its own bytes, and both together are the meanings menu with the gesture tools after it, untouched', () => {
    const off = vizToolDescriptors();
    const meanings = vizToolDescriptors({ meanings: true });
    const both = vizToolDescriptors({ gestures: ALL, meanings: true });
    expect(digest(off)).toBe('94ce7134511d47d109c7dafb4462195edb5058308f8071b9a13ab373400d8b96');
    expect(digest(vizToolDescriptors({ gestures: ALL }))).toBe('92cac5b2a63c8edf4d5b47d0648bd16ee4c8cca9f9887b5bbc7d451750edac1b');
    expect(digest(meanings)).toBe('1f5d59a3d007f3a99530b9131470e5c298bb93483a718238b961e234765206d7');
    expect(digest(both)).toBe('6651fc1b9f86e039e66580521d31a4292081f729db1dcd585ee3e9301e514b6b');
    expect(both).toEqual([...meanings, ...vizToolDescriptors({ gestures: ALL }).slice(off.length)]);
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
    const forward = ready(await port.prepare('viz.step', { to: 'forward' }));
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

  it('shows each clear as an act, frozen; the session receives each one, with the group id and the offer only the land can know', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    expect(Object.isFrozen(prepared.shows)).toBe(true);
    expect(Object.isFrozen((prepared.shows![0] as { act: object }).act)).toBe(true);
    const seen = vi.spyOn(s, 'dispatch');
    await prepared.land();
    expect(seen.mock.calls.map((c) => c[0])).toEqual(prepared.shows!.map((item, i) => ({ ...(item as Extract<VizShowing, { kind: 'act' }>).act, correlationId: 'clear-all#2', asOf: `o-s${2 + i}` })));
  });

  it('a stale-offer refusal while the session stands where this call expects (a view with no such voice) is that clear\'s refusal; the rest still land', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    const dispatch = s.dispatch.bind(s);
    const noVoice = { code: 'stale-offer', op: 'select', detail: 'asOf o-s2 names view "bar" point — view "bar" has no point voice', ts: 0 };
    vi.spyOn(s, 'dispatch').mockImplementationOnce(async (act) => ({ ok: false, verb: act.verb, intent: 'mandatory-analytical', rejection: noVoice }) as never).mockImplementation(dispatch);
    expect(await prepared.land()).toEqual({ ok: false, correlationId: 'clear-all#2', cleared: [{ viewId: 'scatter', commit: 's3' }], refused: [{ viewId: 'bar', gap: noVoice }] });
  });

  it('twin sessions: the tool and `clearAllActions` dispatched directly leave the sessions alike', async () => {
    const [a, b] = [fresh(), fresh()];
    for (const s of [a, b]) {
      await twoSelections(s);
      await vizAsTools(s).call('viz.dispatch', CELL);
    }
    await portOf(a).call('viz.clear_all', {}, { toolCallId: 'call-1', runId: 'run-1' });
    const cause = { requestedBy: 'agent', computedBy: 'agent', intent: 'clear all' } as const;
    for (const act of clearAllActions((await b.overview()).activeSelections, cause, () => `clear-all#${b.log.records.length}`)) {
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

describe('G1–G3: the session judges the position each step expects, at the commit', () => {
  const offered = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession({ requireOffer: true });
  /** The two selections of `twoSelections`, each naming the offer of the position it lands at. */
  async function twoOffered(s: InteractionSession): Promise<void> {
    for (const act of [FORMAL, MID]) await vizAsTools(s).call('viz.dispatch', { ...act, asOf: (await s.overview()).asOf });
  }
  const moved = (expected: string, now: string, left: number, total: number) => ({
    ok: false, reason: 'POSITION_MOVED', left,
    detail: `the session moved since this call was prepared or last landed a step (it expected ${expected}, it stands at ${now}), so ${left === total ? 'nothing was done' : `${left} of its ${total} steps were not sent`} — prepare the call again`,
  });
  const staleGaps = (s: InteractionSession) => s.gaps().filter((g) => g.code === 'stale-offer').length;
  /** A person's clear of the scatter range, as the screen lands it. */
  const personClears = (s: InteractionSession) => s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: null, cause: { requestedBy: 'user', computedBy: 'user', intent: 'clear scatter' } }, { as: 'user' });

  it('a person\'s clear landing between the agent\'s two clears: the agent stops, claims only its own clear, and lands no clear of nothing', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    const real = s.dispatch.bind(s);
    vi.spyOn(s, 'dispatch').mockImplementationOnce(async (act, opts) => {
      const first = await real(act, opts);
      await personClears(s);
      return first;
    }).mockImplementation(real);
    expect(await prepared.land()).toEqual({ ...moved('o-s3', 'o-s4', 1, 2), cleared: [{ viewId: 'bar', commit: 's3' }], correlationId: 'clear-all#2' });
    expect(s.log.records.slice(2).map((r) => [r.viewId, r.cause.requestedBy, r.correlationId])).toEqual([['bar', 'agent', 'clear-all#2'], ['scatter', 'user', undefined]]);
    // the session's own record of the refused clear stays
    expect(staleGaps(s)).toBe(1);
  });

  it('a person\'s clear in flight beside the land: whichever commits second is refused, and the agent claims only its own commits', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    const [answer, person] = await Promise.all([prepared.land(), personClears(s)]);
    const own = s.log.records.filter((r) => r.cause.requestedBy === 'agent' && r.correlationId === 'clear-all#2').map((r) => r.id);
    // the agent's first clear commits first; the person's clear read the session before it, so it is the one refused
    expect(answer).toMatchObject({ ok: true });
    expect((answer['cleared'] as { commit: string }[]).map((c) => c.commit)).toEqual(own);
    expect(person).toMatchObject({ ok: false, rejection: { code: 'stale-offer', op: 'filter' } });
    // no clear of a view whose selection was already gone: the scatter clear is the agent's alone
    expect(s.log.records.filter((r) => r.viewId === 'scatter' && r.value === null)).toHaveLength(1);
  });

  it('clear_all prepared twice, landed twice: the second is refused at its first step and lands nothing — two clears, not four', async () => {
    const s = fresh();
    await twoSelections(s);
    const port = portOf(s);
    const [first, second] = [ready(await port.prepare('viz.clear_all', {})), ready(await port.prepare('viz.clear_all', {}))];
    expect(await first.land()).toMatchObject({ ok: true, correlationId: 'clear-all#2' });
    expect(await second.land()).toEqual({ ...moved('o-s2', 'o-s4', 2, 2), cleared: [] });
    expect(s.log.records).toHaveLength(4);
    expect(staleGaps(s)).toBe(1);
  });

  it('open prepared twice, landed twice: the second is refused, and its group id is never handed out', async () => {
    const s = fresh();
    const port = portOf(s);
    const [first, second] = [ready(await port.prepare('viz.open', { viewId: 'bar' })), ready(await port.prepare('viz.open', { viewId: 'bar' }))];
    expect(await first.land()).toEqual({ ok: true, front: 'bar', landed: ['s1', 's2'] });
    expect(await second.land()).toEqual({ ...moved('o-root', 'o-s2', 2, 2), landed: [] });
    expect(s.log.records.map((r) => r.correlationId)).toEqual(['open#0', 'open#0']);
    expect(staleGaps(s)).toBe(1);
  });

  it('open: a person\'s act between the two notes stops it; the answer names only the note this call landed', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.open', { viewId: 'bar' }));
    const real = s.dispatch.bind(s);
    vi.spyOn(s, 'dispatch').mockImplementationOnce(async (act, opts) => {
      const first = await real(act, opts);
      await personClears(s);
      return first;
    }).mockImplementation(real);
    expect(await prepared.land()).toEqual({ ...moved('o-s3', 'o-s4', 1, 2), landed: ['s3'], correlationId: 'open#2' });
    expect(s.log.records.at(-1)).toMatchObject({ viewId: 'scatter', cause: { requestedBy: 'user' } });
  });

  it('a group id is made at the land, from the session, so two groups never share one', async () => {
    const s = fresh();
    await twoSelections(s);
    await portOf(s).call('viz.clear_all', {});
    await twoSelections(s);
    await portOf(s).call('viz.clear_all', {});
    expect([...new Set(s.log.records.map((r) => r.correlationId).filter((id) => id !== undefined))]).toEqual(['clear-all#2', 'clear-all#6']);
  });

  it('a step back prepared, a newer act landed, then the land: refused, the cursor stays; a step to a named commit still lands', async () => {
    const s = fresh();
    await twoSelections(s);
    const port = portOf(s);
    const back = ready(await port.prepare('viz.step', { to: 'back' }));
    const named = ready(await port.prepare('viz.step', { to: 's1' }));
    await vizAsTools(s).call('viz.dispatch', CELL);
    expect(await back.land()).toEqual(moved('o-s2', 'o-s3', 1, 1));
    expect(s.cursor()).toBe('s3');
    expect(await named.land()).toMatchObject({ ok: true, cursor: 's1' });
    expect(s.gaps()).toEqual([]);
  });

  it('G2: the cursor is where it was, but a person branched from it: "forward" now leads elsewhere, and the land is refused', async () => {
    const s = fresh();
    await twoSelections(s);
    s.seek('s1');
    const forward = ready(await portOf(s).prepare('viz.step', { to: 'forward' }));
    expect(forward.shows).toEqual([{ kind: 'step', to: 's2', direction: 'forward' }]);
    await vizAsTools(s).call('viz.dispatch', CELL);
    s.seek('s1');
    expect(await forward.land()).toEqual({ ...moved('o-s1', 'o-s1', 1, 1), detail: 'the record changed since this call was prepared: a step forward from here now leads to s3, not s2, so nothing was done — prepare the call again' });
    expect(s.cursor()).toBe('s1');
  });

  it('G3: a land that never settles holds no later call, and a call made from inside a land runs', async () => {
    const s = fresh();
    await twoSelections(s);
    const port = portOf(s);
    const real = s.dispatch.bind(s);
    vi.spyOn(s, 'dispatch').mockImplementationOnce(() => new Promise(() => undefined)).mockImplementation(real);
    void port.call('viz.clear_all', {});
    expect(await port.call('viz.step', { to: 'back' })).toMatchObject({ ok: true, cursor: 's1' });
    const t = fresh();
    await twoSelections(t);
    const inner = portOf(t);
    let reentered: unknown;
    const tReal = t.dispatch.bind(t);
    vi.spyOn(t, 'dispatch').mockImplementationOnce(async (act, opts) => {
      reentered = await inner.call('viz.open', { viewId: 'bar' });
      return tReal(act, opts);
    }).mockImplementation(tReal);
    expect(await inner.call('viz.clear_all', {})).toEqual({ ...moved('o-s2', 'o-s4', 2, 2), cleared: [] });
    expect(reentered).toEqual({ ok: true, front: 'bar', landed: ['s3', 's4'] });
  });

  it('a land that throws rejects with what it threw, and the next call on the session runs', async () => {
    const s = fresh();
    await twoSelections(s);
    const port = portOf(s);
    const thrown = new Error('the host went away');
    const dispatch = vi.spyOn(s, 'dispatch').mockRejectedValueOnce(thrown);
    await expect(port.call('viz.clear_all', {})).rejects.toBe(thrown);
    dispatch.mockRestore();
    expect(await port.call('viz.step', { to: 'back' })).toMatchObject({ ok: true });
  });

  it('a session that requires an offer: clear_all, open and step land, each step naming the position it expects, and file no gap', async () => {
    const s = offered();
    await twoOffered(s);
    expect(s.log.records).toHaveLength(2);
    const port = portOf(s);
    expect(await port.call('viz.clear_all', {})).toMatchObject({ ok: true, cleared: [{ viewId: 'bar' }, { viewId: 'scatter' }] });
    expect(await port.call('viz.open', { viewId: 'bar' })).toMatchObject({ ok: true, front: 'bar' });
    expect(await port.call('viz.step', { to: 'back' })).toMatchObject({ ok: true });
    expect(s.gaps()).toEqual([]);
    expect((await s.overview()).activeSelections).toHaveLength(0);
  });

  it('a session that requires an offer: a moved position is refused by the session at the first step', async () => {
    const s = offered();
    await twoOffered(s);
    const clear = ready(await portOf(s).prepare('viz.clear_all', {}));
    await vizAsTools(s).call('viz.dispatch', { ...CELL, asOf: (await s.overview()).asOf });
    expect(await clear.land()).toEqual({ ...moved('o-s2', 'o-s3', 2, 2), cleared: [] });
    expect(s.log.records).toHaveLength(3);
    expect(staleGaps(s)).toBe(1);
  });

  it('two gesture calls started back to back: the first lands whole, the second is refused with no commit', async () => {
    const s = fresh();
    await twoSelections(s);
    const port = portOf(s);
    const [a, b] = await Promise.all([port.call('viz.clear_all', {}), port.call('viz.clear_all', {})]);
    expect(a).toEqual({ ok: true, correlationId: 'clear-all#2', cleared: [{ viewId: 'bar', commit: 's3' }, { viewId: 'scatter', commit: 's4' }] });
    expect(b).toMatchObject({ ok: false, reason: 'POSITION_MOVED', cleared: [], left: 2 });
    expect(s.log.records).toHaveLength(4);
    const t = fresh();
    await twoSelections(t);
    // a plain act started beside it commits before clear_all reads the position, so clear_all clears what is
    // in force where it read: the two first picks and the new cell, one clear each
    const both = await Promise.all([portOf(t).call('viz.clear_all', {}), vizAsTools(t).call('viz.dispatch', CELL)]);
    expect(both[1]).toMatchObject({ ok: true, commit: { id: 's3' } });
    expect(both[0]).toEqual({ ok: true, correlationId: 'clear-all#3', cleared: [{ viewId: 'bar', commit: 's4' }, { viewId: 'scatter', commit: 's5' }] });
    expect((await t.overview()).activeSelections).toEqual([]);
    expect(t.gaps()).toEqual([]);
  });
});

describe('F4, F9: arguments of the wrong shape are refusals; one owner for each rule', () => {
  it('every gesture tool handed null, a number or a list for its arguments answers a refusal, never a throw', async () => {
    const port = portOf(fresh());
    for (const name of ALL) {
      for (const args of [null, 5, ['x']]) {
        const result = await port.call(`viz.${name}`, args as never);
        expect(result, `${name} ${JSON.stringify(args)}`).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
      }
    }
  });

  it('the one closed object below the top level of the default menu is `window`, new with the rule, so the null rule moves no answer a host had', () => {
    const closedBelow = vizToolDescriptors().flatMap((tool) => {
      const properties = ((tool.inputSchema as { properties?: Record<string, { additionalProperties?: unknown }> }).properties) ?? {};
      return Object.entries(properties).filter(([, p]) => p.additionalProperties === false).map(([name]) => `${tool.name}.${name}`);
    });
    expect(closedBelow).toEqual(['viz.dispatch.window']);
    const withRows = vizToolDescriptors({ gestures: ['rows'] }).find((t) => t.name === 'viz.rows')!;
    expect((withRows.inputSchema as { properties: Record<string, { additionalProperties?: unknown }> }).properties['sort']!.additionalProperties).toBe(false);
  });

  it('`viz.open` sends its notes to the one owner of the dashboard layout identity', async () => {
    const prepared = ready(await portOf(fresh()).prepare('viz.open', { viewId: 'bar' }));
    expect(DASHBOARD_LAYOUT).toBe('layout:dashboard');
    expect(prepared.shows!.map((item) => ((item as Extract<VizShowing, { kind: 'act' }>).act as { viewId?: string }).viewId)).toEqual([DASHBOARD_LAYOUT, DASHBOARD_LAYOUT]);
  });

  it('a name given twice in `gestures` is a TypeError when the port is built', () => {
    expect(() => vizAsTools(fresh(), { gestures: ['step', 'rows', 'step'] })).toThrow(new TypeError('gestures names "step" twice — name each gesture tool once'));
  });

  it('an intent that is not a text is no intent, as `viz.dispatch` reads it: the default words are stored', async () => {
    const s = fresh();
    await twoSelections(s);
    await portOf(s).call('viz.clear_all', { intent: 5 });
    expect(s.log.records.slice(2).map((r) => r.cause.intent)).toEqual(['clear all', 'clear all']);
    await portOf(s).call('viz.open', { viewId: 'bar', intent: { say: 'x' } });
    expect(s.log.records.slice(4).map((r) => r.cause.intent)).toEqual(['layout = focus', 'layout = focus on bar']);
    await vizAsTools(s).call('viz.dispatch', { ...FORMAL, intent: 5 });
    expect(s.log.records.at(-1)!.cause.intent).toBe((await (async () => {
      const t = fresh();
      await vizAsTools(t).call('viz.dispatch', FORMAL);
      return t.log.records[0]!.cause.intent;
    })()));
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
