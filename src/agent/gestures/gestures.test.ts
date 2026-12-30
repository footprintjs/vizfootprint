/**
 * THE GESTURE TOOLS — each one's answers and refusals, and the prepare laws they keep.
 *
 *  - Menu: with no option the menu keeps its bytes; with each option its digest is pinned; the order is fixed.
 *  - Case tables: every answer and every refusal of `step`, `clear_all`, `open`, `rows` and `hover`.
 *  - Twin sessions: `port.call` against the session's own door called directly (`seek`, `clearAllAction` +
 *    `dispatch`, the layout notes) leaves both sessions alike, for step, clear_all and open.
 *  - P1/P2/P3: `call` is prepare then land; prepare lands nothing; land lands once.
 *  - `shows`: frozen, equal to what lands, never with `act`.
 *  - Edit after prepare (generated): every field of the arguments and the context replaced by another call's
 *    changes nothing that lands.
 *  - G1–G3: each step is sent with the position it expects and the session judges it at the commit; a moved
 *    one stops the call (`POSITION_MOVED`, only this call's own commits claimed); `clear_all` is one act, so a
 *    move refuses it whole; a session that requires an offer is answered; no queue holds a later or re-entrant call.
 *  - F4, F9: arguments of the wrong shape are refusals; duplicate names throw; a non-text intent is no intent;
 *    the dashboard layout identity has one owner.
 */
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, vizToolDescriptors, vizToolNames } from '../index.js';
import type { VizPrepared, VizShowing, VizToolCallContext, VizToolResult } from '../index.js';
import { CLEAR_ALL_VIEW_ID, clearAllAction, clearAllActions, stepBackTarget, stepForwardTarget, type DispatchAction, type InteractionSession } from '../../session/index.js';
import { DASHBOARD_LAYOUT } from '../../def/index.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { GESTURE_TOOLS, gestureDescriptors, type VizGestureTool } from './menu.js';
import { allCalculations } from '../../calculations/index.js';

const fresh = (): InteractionSession => buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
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
    expect(digest(vizToolDescriptors())).toBe('fc55ecb4929c2bb1c0502c4e4cc52a6bbb14f84e364e5ea5f9b3a3b405d37775');
    expect(vizToolDescriptors({ gestures: [] })).toEqual(vizToolDescriptors());
    expect(vizAsTools(fresh(), { gestures: [] }).tools()).toEqual(vizToolDescriptors());
  });

  it('sends an agent that wants a number from `rows` to `hover`, but only where `hover` is on the menu too', () => {
    const rowsOf = (gestures: VizGestureTool[]) => vizToolDescriptors({ gestures }).find(({ name }) => name === 'viz.rows')!;
    const [alone, beside] = [rowsOf(['rows']), rowsOf(['hover', 'rows'])];
    expect(alone.description).not.toContain('hover');
    expect(beside).toEqual({ ...alone, description: `${alone.description} To count the rows of one mark, call hover: one call, and no rows to read.` });
    expect(vizToolDescriptors({ gestures: ['hover'] }).at(-1)!.description).toMatch(/^Count the rows of one mark /);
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
        "all": "ac153a547feaa08e53af42c1ecaf9642134ee0f3e550a96850b35fbb7d8f8a48",
        "clear_all": "0a9c75837520632d8ffadb7d0bc4d325925b616881f1d1c5cc47783c93afe95c",
        "hover": "5bc6435b6dce3ce739f653fff1cb5e244ec32bd83114f9f2b9d62ba935d6a785",
        "open": "62abf3df1e742c4b91da9d931c5772ace19bb523ad7fddb83e10143596df2e0d",
        "rows": "af01f7c9662f46d5dd640c92aad4576406e733d3018a7178cdfdb7869e9bcc57",
        "step": "fd70225b0b87ebb4fc99ae687a1a31cf7e729376125a3d7d602ac657e7383037",
      }
    `);
    for (const g of ALL) expect(vizAsTools(fresh(), { gestures: [g] }).tools()).toEqual(vizToolDescriptors({ gestures: [g] }));
  });

  it('beside `meanings`: each option alone keeps its own bytes, and both together are the meanings menu with the gesture tools after it, untouched', () => {
    const off = vizToolDescriptors();
    const meanings = vizToolDescriptors({ meanings: true });
    const both = vizToolDescriptors({ gestures: ALL, meanings: true });
    expect(digest(off)).toBe('fc55ecb4929c2bb1c0502c4e4cc52a6bbb14f84e364e5ea5f9b3a3b405d37775');
    expect(digest(vizToolDescriptors({ gestures: ALL }))).toBe('ac153a547feaa08e53af42c1ecaf9642134ee0f3e550a96850b35fbb7d8f8a48');
    expect(digest(meanings)).toBe('bcf1c0ce801a0c6754d458b0f2cc807e98d0832155085690e485f92b8625f061');
    expect(digest(both)).toBe('60e90a67cd879a59dd976536b322b810627f52504bb39b24a0410eee7d57d2fd');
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

  it('the shown act names the views it will clear, never "all"; a lone selection shows its ordinary clear', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    expect(prepared.shows).toEqual([{ kind: 'act', act: { verb: 'select', viewId: CLEAR_ALL_VIEW_ID, clear: ['bar', 'scatter'], cause: { requestedBy: 'agent', computedBy: 'agent' } } }]);
    expect((await prepared.land()).ok).toBe(true);
    const one = fresh();
    await vizAsTools(one).call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Work' });
    expect(ready(await portOf(one).prepare('viz.clear_all', {})).shows).toMatchObject([{ kind: 'act', act: { verb: 'select', viewId: 'bar', value: null } }]);
  });

  it('clears every selection in force as one act, one commit, and lists what it cleared', async () => {
    const s = fresh();
    await twoSelections(s);
    await vizAsTools(s).call('viz.dispatch', { verb: 'select', viewId: 'cluster', field: 'category', values: ['Party', 'Work'] });
    expect(await portOf(s).call('viz.clear_all', {})).toEqual({
      ok: true, cleared: [{ viewId: 'bar', commit: 's4' }, { viewId: 'scatter', commit: 's4' }, { viewId: 'cluster', commit: 's4' }],
    });
    const records = s.log.records.slice(3);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ viewId: CLEAR_ALL_VIEW_ID, value: null, cause: { requestedBy: 'agent' }, clears: [{ viewId: 'bar' }, { viewId: 'scatter' }, { viewId: 'cluster' }] });
    expect(records[0]!.cause).not.toHaveProperty('intent'); // the call gave no reason, and none is made up
    expect('correlationId' in records[0]!).toBe(false);
    expect((await s.overview()).activeSelections).toEqual([]);
  });

  it('one selection is the ordinary clear of it; the host\'s turn label names the act when it gives one', async () => {
    const s = fresh();
    await vizAsTools(s).call('viz.dispatch', CELL);
    expect(await portOf(s).call('viz.clear_all', { intent: 'start over' })).toEqual({ ok: true, cleared: [{ viewId: 'scatter', commit: 's2' }] });
    expect(s.log.records[1]).toMatchObject({ viewId: 'scatter', value: null, cause: { intent: 'start over' } });
    expect('correlationId' in s.log.records[1]!).toBe(false);
    await twoSelections(s);
    expect(await portOf(s).call('viz.clear_all', {}, { toolCallId: 'c', correlationId: 'turn-3' })).toEqual({
      ok: true, correlationId: 'turn-3', cleared: [{ viewId: 'bar', commit: 's5' }, { viewId: 'scatter', commit: 's5' }],
    });
    expect(s.log.records.at(-1)).toMatchObject({ viewId: CLEAR_ALL_VIEW_ID, correlationId: 'turn-3' });
  });

  it('a refusal of the one act is the session\'s word on all of it: every selection under refused, none cleared, none landed', async () => {
    for (const gap of [
      { code: 'guard-failed', op: 'select', detail: 'refused', ts: 0 },
      // a stale-offer while the session stands where this call expects is the session's refusal, not a move
      { code: 'stale-offer', op: 'select', detail: 'asOf o-s2 names view "bar" point — view "bar" has no point voice', ts: 0 },
    ]) {
      const s = fresh();
      await twoSelections(s);
      const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
      vi.spyOn(s, 'dispatch').mockImplementationOnce(async (act) => ({ ok: false, verb: act.verb, intent: 'mandatory-analytical', rejection: gap }) as never);
      expect(await prepared.land()).toEqual({ ok: false, cleared: [], refused: [{ viewId: 'bar', gap }, { viewId: 'scatter', gap }] });
      expect(s.log.records).toHaveLength(2);
      expect((await s.overview()).activeSelections).toHaveLength(2);
    }
  });

  it('shows the one act, frozen; the session receives it once, with the offer only the land can know', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    expect(Object.isFrozen(prepared.shows)).toBe(true);
    expect(prepared.shows).toHaveLength(1);
    expect(Object.isFrozen((prepared.shows![0] as { act: object }).act)).toBe(true);
    const seen = vi.spyOn(s, 'dispatch');
    await prepared.land();
    expect(seen.mock.calls.map((c) => c[0])).toEqual([{ ...(prepared.shows![0] as Extract<VizShowing, { kind: 'act' }>).act, asOf: 'o-s2' }]);
  });

  it('twin sessions: the tool and `clearAllAction` dispatched directly leave the sessions alike', async () => {
    const [a, b] = [fresh(), fresh()];
    for (const s of [a, b]) {
      await twoSelections(s);
      await vizAsTools(s).call('viz.dispatch', CELL);
    }
    await portOf(a).call('viz.clear_all', {}, { toolCallId: 'call-1', runId: 'run-1' });
    const cause = { requestedBy: 'agent', computedBy: 'agent' } as const;
    await b.dispatch(clearAllAction(cause), { as: 'agent', agentCall: { toolCallId: 'call-1', runId: 'run-1' } });
    expect(stateOf(a)).toBe(stateOf(b));
    // one selection in force: the ordinary clear, as `clearAllActions` gives it
    const [c, d] = [fresh(), fresh()];
    for (const s of [c, d]) await vizAsTools(s).call('viz.dispatch', MID);
    await portOf(c).call('viz.clear_all', {}, { toolCallId: 'call-2', runId: 'run-1' });
    for (const act of clearAllActions((await d.overview()).activeSelections, cause)) await d.dispatch(act, { as: 'agent', agentCall: { toolCallId: 'call-2', runId: 'run-1' } });
    expect(stateOf(c)).toBe(stateOf(d));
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
  const offered = (): InteractionSession => buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession({ requireOffer: true });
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

  it('a person\'s clear landing after the prepare: the agent\'s clear is refused whole, and the other selection is still in force', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    await personClears(s);
    expect(await prepared.land()).toEqual({ ...moved('o-s2', 'o-s3', 1, 1), cleared: [] });
    expect(s.log.records.slice(2).map((r) => [r.viewId, r.cause.requestedBy])).toEqual([['scatter', 'user']]);
    expect((await s.overview()).activeSelections.map((a) => a.viewId)).toEqual(['bar']);
    // the session's own record of the refused clear stays
    expect(staleGaps(s)).toBe(1);
  });

  it('a person\'s clear in flight beside the land: the agent\'s one commit lands whole, and the agent claims only that commit', async () => {
    const s = fresh();
    await twoSelections(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    const [answer, person] = await Promise.all([prepared.land(), personClears(s)]);
    // the clear of several commits as it is judged, with no await between: the person's clear reads the session after it
    expect(answer).toEqual({ ok: true, cleared: [{ viewId: 'bar', commit: 's3' }, { viewId: 'scatter', commit: 's3' }] });
    expect(person).toMatchObject({ ok: true, commit: { parent: 's3' } });
    expect(s.log.records.filter((r) => r.cause.requestedBy === 'agent' && r.value === null).map((r) => r.id)).toEqual(['s3']);
  });

  it('clear_all prepared twice, landed twice: the second is refused and lands nothing — one clear, not two', async () => {
    const s = fresh();
    await twoSelections(s);
    const port = portOf(s);
    const [first, second] = [ready(await port.prepare('viz.clear_all', {})), ready(await port.prepare('viz.clear_all', {}))];
    expect(await first.land()).toMatchObject({ ok: true, cleared: [{ viewId: 'bar', commit: 's3' }, { viewId: 'scatter', commit: 's3' }] });
    expect(await second.land()).toEqual({ ...moved('o-s2', 'o-s3', 1, 1), cleared: [] });
    expect(s.log.records).toHaveLength(3);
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

  it('two clears of all are two commits, and neither carries a group id the call did not give', async () => {
    const s = fresh();
    await twoSelections(s);
    await portOf(s).call('viz.clear_all', {});
    await twoSelections(s);
    await portOf(s).call('viz.clear_all', {});
    expect(s.log.records.filter((r) => r.viewId === CLEAR_ALL_VIEW_ID).map((r) => r.id)).toEqual(['s3', 's6']);
    expect(s.log.records.some((r) => r.correlationId !== undefined)).toBe(false);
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
    expect(await inner.call('viz.clear_all', {})).toEqual({ ...moved('o-s2', 'o-s4', 1, 1), cleared: [] });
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
    expect(await clear.land()).toEqual({ ...moved('o-s2', 'o-s3', 1, 1), cleared: [] });
    expect(s.log.records).toHaveLength(3);
    expect(staleGaps(s)).toBe(1);
  });

  it('two gesture calls started back to back: the first lands whole, the second is refused with no commit', async () => {
    const s = fresh();
    await twoSelections(s);
    const port = portOf(s);
    const [a, b] = await Promise.all([port.call('viz.clear_all', {}), port.call('viz.clear_all', {})]);
    expect(a).toEqual({ ok: true, cleared: [{ viewId: 'bar', commit: 's3' }, { viewId: 'scatter', commit: 's3' }] });
    expect(b).toMatchObject({ ok: false, reason: 'POSITION_MOVED', cleared: [], left: 1 });
    expect(s.log.records).toHaveLength(3);
    const t = fresh();
    await twoSelections(t);
    // a plain act started beside it commits before clear_all reads the position, so clear_all clears what is
    // in force where it read: the first pick and the new cell, in one commit
    const both = await Promise.all([portOf(t).call('viz.clear_all', {}), vizAsTools(t).call('viz.dispatch', CELL)]);
    expect(both[1]).toMatchObject({ ok: true, commit: { id: 's3' } });
    expect(both[0]).toEqual({ ok: true, cleared: [{ viewId: 'bar', commit: 's4' }, { viewId: 'scatter', commit: 's4' }] });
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

  it('an intent that is not a text is no intent, as `viz.dispatch` reads it: a clear stores none, an open stores its own words', async () => {
    const s = fresh();
    await twoSelections(s);
    await portOf(s).call('viz.clear_all', { intent: 5 });
    expect(s.log.records.slice(2).map((r) => 'intent' in r.cause)).toEqual([false]);
    await portOf(s).call('viz.open', { viewId: 'bar', intent: { say: 'x' } });
    expect(s.log.records.slice(3).map((r) => r.cause.intent)).toEqual(['layout = focus', 'layout = focus on bar']);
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
    expect(s.log.records).toHaveLength(3);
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
