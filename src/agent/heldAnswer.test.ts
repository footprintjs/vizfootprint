/**
 * A HOST THAT HOLDS A CALL: `land({ approval })`, `stale()` and `decline(...)`.
 *
 * | case                                                 | what holds                                                           |
 * |------------------------------------------------------|----------------------------------------------------------------------|
 * | `land()`                                             | today's land: the same log as `call`, no approval anywhere           |
 * | `land({ approval })` of one act                      | the commit records `{ by, approver? }`                               |
 * | `land({ approval })` of a group (`clear_all`, `open`)| every commit of the group records it                                 |
 * | the session moved since prepare                      | `POSITION_MOVED`: nothing lands (without an approval it lands, as before) |
 * | a session that requires an offer                     | the approved land stands at the position it was prepared at          |
 * | an approval that cannot be read                      | `PAYLOAD_INVALID`, nothing lands, the call can still be landed       |
 * | a call that lands no commit through the act door     | `NOTHING_TO_APPROVE` for an approval and for a decline; nothing recorded |
 * | `decline(...)`                                       | one gap, one `refused` act, no commit; `DECLINED`, once              |
 * | `land` after `decline`, `decline` after `land`       | the decline's answer; `ALREADY_LANDED`                               |
 * | `stale()`                                            | false until the session stands elsewhere; a read, any number of times |
 * | any argument of any tool, and the host context       | never produces the field                                             |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import type { VizPrepared, VizToolResult } from './index.js';
import { openOrderedHistory, type InteractionSession } from '../session/index.js';
import { declineAct } from '../session/approvedAct.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import type { VizGestureTool } from './gestures/menu.js';

/** A ready call as the library's own port hands it: both of the host's doors are there. */
type Ready = Extract<VizPrepared, { status: 'ready' }> & Required<Pick<Extract<VizPrepared, { status: 'ready' }>, 'stale' | 'decline'>>;
const fresh = (options?: Parameters<ReturnType<typeof buildDashboard>['createSession']>[0]): InteractionSession => buildDashboard(makeDashboardDef()).createSession(options);
const GESTURES: VizGestureTool[] = ['step', 'clear_all', 'rows', 'open', 'hover'];
const portOf = (session: InteractionSession) => vizAsTools(session, { gestures: GESTURES, chartKinds: true });
const ready = (p: VizPrepared): Ready => {
  if (p.status !== 'ready') throw new Error(`expected a ready call, got ${JSON.stringify(p)}`);
  if (typeof p.stale !== 'function' || typeof p.decline !== 'function') throw new Error(`a ready call of the library's port lacks a door: ${p.tool}`);
  return p as Ready;
};
const yes = { by: 'user', approver: 'reviewer-7' } as const;
const FORMAL = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };
const PARTY = { verb: 'select', viewId: 'bar', field: 'category', value: 'Party' };
const MID = { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] };
const CALL = { toolCallId: 'call-7', runId: 'run-2' };
/** What must not move when nothing lands. */
const standing = (s: InteractionSession) => JSON.stringify({ log: s.log.records, head: s.head, cursor: s.cursor(), paths: s.paths({ includeArchived: true }), revision: s.revision });
const recorded = (s: InteractionSession) => JSON.stringify({ standing: standing(s), gaps: s.gaps() });
const person = (s: InteractionSession, value = 'Work') => s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value, cause: { requestedBy: 'user', computedBy: 'user' } }, { as: 'user' });

describe('land with no approval is the land it always was', () => {
  it('writes the log `call` writes, with no approval anywhere', async () => {
    const [called, landed] = [fresh(), fresh()];
    await portOf(called).call('viz.dispatch', FORMAL, CALL);
    const prepared = ready(await portOf(landed).prepare('viz.dispatch', FORMAL, CALL));
    await prepared.land();
    expect(JSON.stringify(landed.log.records)).toBe(JSON.stringify(called.log.records));
    expect(JSON.stringify(landed.log.records)).not.toContain('approval');
  });

  it.each([
    ['an event-like object', { type: 'click', target: {} }],
    ['a number', 7],
    ['text', 'approval'],
    ['null', null],
    ['a function', () => ({ approval: yes })],
    ['an object that inherits an approval', Object.create({ approval: yes })],
    ['options with no approval', { approval: undefined }],
  ])('%s handed to land states no approval: it lands as land() does', async (_name, options) => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    expect(await prepared.land(options as never)).toMatchObject({ ok: true });
    expect(s.log.records).toHaveLength(1);
    expect(s.log.records[0]).not.toHaveProperty('approval');
  });

  it('a prepared call is frozen, and has the three host doors', async () => {
    const prepared = ready(await portOf(fresh()).prepare('viz.dispatch', FORMAL));
    expect(Object.isFrozen(prepared)).toBe(true);
    expect(Object.keys(prepared)).toEqual(['status', 'tool', 'act', 'land', 'stale', 'decline']);
  });
});

describe('land({ approval })', () => {
  it('records who approved on the commit of one act, beside the call it was asked in', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL, CALL));
    const answer = await prepared.land({ approval: yes });
    expect(answer).toMatchObject({ ok: true });
    expect(s.log.records).toHaveLength(1);
    expect(s.log.records[0]).toMatchObject({ agentCall: CALL, approval: yes, cause: { requestedBy: 'agent', computedBy: 'agent' } });
    // the position it was prepared at is judged, never kept
    expect(JSON.stringify(s.log.records)).not.toContain('o-root');
  });

  it('records it on a declared analysis', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.declare_analysis', { analysisId: 'correlation' }));
    expect(await prepared.land({ approval: { by: 'user' } })).toMatchObject({ ok: true });
    expect(s.log.records.at(-1)!.approval).toEqual({ by: 'user' });
  });

  it('records it on every commit of a group: clear_all', async () => {
    const s = fresh();
    const port = portOf(s);
    await port.call('viz.dispatch', FORMAL);
    await port.call('viz.dispatch', MID);
    const prepared = ready(await port.prepare('viz.clear_all', {}, CALL));
    const answer = await prepared.land({ approval: yes });
    expect(answer).toMatchObject({ ok: true, cleared: [{ viewId: 'bar' }, { viewId: 'scatter' }] });
    const clears = s.log.records.slice(2);
    expect(clears).toHaveLength(2);
    expect(clears.map((r) => r.approval)).toEqual([yes, yes]);
    expect(new Set(clears.map((r) => r.correlationId)).size).toBe(1);
    expect(clears[0]!.correlationId).toBe((answer as { correlationId: string }).correlationId);
    // the two selections made before, with no approval, say nothing of one
    for (const r of s.log.records.slice(0, 2)) expect(r).not.toHaveProperty('approval');
  });

  it('records it on every commit of a group: open', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.open', { viewId: 'scatter' }));
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: true, front: 'scatter' });
    expect(s.log.records).toHaveLength(2);
    expect(s.log.records.map((r) => r.approval)).toEqual([yes, yes]);
  });

  it('with no approval, a group lands as it always did', async () => {
    const [plain, approved] = [fresh(), fresh()];
    for (const s of [plain, approved]) {
      const port = portOf(s);
      await port.call('viz.dispatch', FORMAL);
      await port.call('viz.dispatch', MID);
    }
    await ready(await portOf(plain).prepare('viz.clear_all', {})).land();
    await ready(await portOf(approved).prepare('viz.clear_all', {})).land({ approval: yes });
    expect(JSON.stringify(plain.log.records)).not.toContain('approval');
    // the approval is the only difference between the two logs
    const without = approved.log.records.map(({ approval: _approval, ...rest }) => rest);
    expect(JSON.stringify(without.map(({ ts: _t, ...r }) => r))).toBe(JSON.stringify(plain.log.records.map(({ ts: _t, ...r }) => r)));
  });
});

describe('a yes covers what was shown', () => {
  it('the session moved since prepare: POSITION_MOVED, and nothing lands', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    expect(prepared.stale()).toBe(false);
    await person(s);
    expect(prepared.stale()).toBe(true);
    const before = standing(s);
    const answer = await prepared.land({ approval: yes });
    expect(answer).toEqual({ ok: false, reason: 'POSITION_MOVED', left: 1,
      detail: 'the session moved since this call was prepared or last landed a step (it expected o-root, it stands at o-s1), so nothing was done — prepare the call again' });
    expect(standing(s)).toBe(before);
    // the session's own refusal of the moved position is its record, as it is for a gesture tool
    expect(s.gaps().map((g) => g.code)).toEqual(['stale-offer']);
    // the call is spent: the same answer again
    expect(await prepared.land({ approval: yes })).toBe(answer);
  });

  it('with no approval the same land still lands, as before', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    await person(s);
    expect(await prepared.land()).toMatchObject({ ok: true });
    expect(s.log.records).toHaveLength(2);
  });

  it('a group the session moved under: nothing of it lands', async () => {
    const s = fresh();
    const port = portOf(s);
    await port.call('viz.dispatch', FORMAL);
    await port.call('viz.dispatch', MID);
    const prepared = ready(await port.prepare('viz.clear_all', {}));
    await person(s);
    const before = standing(s);
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: false, reason: 'POSITION_MOVED', left: 2, cleared: [] });
    expect(standing(s)).toBe(before);
  });

  it('a session that requires an offer: the approved land stands at the position it was prepared at', async () => {
    const s = fresh({ requireOffer: true });
    const unapproved = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    expect(await unapproved.land()).toMatchObject({ ok: false, gap: { code: 'stale-offer' } });
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: true });
    expect(s.log.records[0]!.approval).toEqual(yes);
  });

  it('the act\'s own stale offer is still the session\'s refusal, in its words', async () => {
    const s = fresh();
    await person(s);
    const prepared = ready(await portOf(s).prepare('viz.dispatch', { ...FORMAL, asOf: 'o-root' }));
    const answer = await prepared.land({ approval: yes });
    expect(answer).toMatchObject({ ok: false, gap: { code: 'stale-offer', detail: 'asOf o-root is stale — the position moved since whats_here answered; the current position is o-s1' } });
    expect(answer).not.toHaveProperty('reason', 'POSITION_MOVED');
    expect(s.log.records).toHaveLength(1);
  });

  it('any other refusal of an approved act is the session\'s own answer', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', { verb: 'select', viewId: 'nowhere', field: 'category', value: 'Formal' }));
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: false, gap: { code: 'needs-view' } });
  });
});

describe('an approval that cannot be read', () => {
  it.each([
    ['not an object', { approval: 'user' }, 'approval must be an object that names who approved: { by, approver? }'],
    ['null', { approval: null }, 'approval must be an object that names who approved: { by, approver? }'],
    ['not an actor', { approval: { by: 'admin' } }, 'approval.by must be one of user|agent|system'],
    ['a label out of bounds', { approval: { by: 'user', approver: '' } }, 'approval.approver, if present, must be text of 1 to 256 characters'],
    ['an extra key', { approval: { by: 'user', commit: 's1' } }, 'approval carries an unknown key'],
    ['a position, which is the port\'s to state', { approval: { by: 'user', asOf: 'o-root' } }, 'approval carries an unknown key'],
    ['a getter inside', { approval: Object.defineProperty({}, 'by', { enumerable: true, get: () => 'user' }) }, 'approval.by must be plain data, not a getter'],
    ['a getter for the approval', Object.defineProperty({}, 'approval', { enumerable: true, get: () => { throw new Error('ran'); } }), 'approval must be plain data, not a getter'],
    ['options that cannot be read', new Proxy({}, { getOwnPropertyDescriptor: () => { throw new Error('ran'); } }), 'the options of land could not be read as plain data'],
  ])('%s: PAYLOAD_INVALID, nothing lands, and the call can still be landed', async (_name, options, detail) => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    const before = recorded(s);
    expect(await prepared.land(options as never)).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail });
    expect(recorded(s)).toBe(before);
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: true });
    expect(s.log.records[0]!.approval).toEqual(yes);
  });
});

/** Calls that land no commit through the act door. `ready` readies the session first, when the call needs it. */
const NOTHING: readonly (readonly [string, string, unknown, string, ((s: InteractionSession) => Promise<unknown>)?])[] = [
  ['a read', 'viz.whats_here', {}, 'this call (whats_here) lands no commit through the act door'],
  ['why', 'viz.why', { target: 'price' }, 'this call (why) lands no commit through the act door'],
  ['compare', 'viz.compare', { a: 'main', b: 'main' }, 'this call (compare) lands no commit through the act door'],
  ['a listing of chart kinds', 'viz.chart_kinds', {}, 'this call (chart_kinds) lands no commit through the act door'],
  ['a path\'s change', 'viz.paths', { action: 'list' }, 'this call (paths) lands no commit through the act door'],
  ['a fork', 'viz.fork', { fromCommitId: 's1' }, 'a fork lands no commit', (s) => person(s)],
  ['a bookmark', 'viz.bookmark', { label: 'here' }, 'a bookmark lands no commit', (s) => person(s)],
  ['a navigate to a view', 'viz.dispatch', { verb: 'navigate', viewId: 'bar' }, 'a navigate to a view lands no commit'],
  ['a step', 'viz.step', { to: 'back' }, 'this call (step) lands no commit through the act door', async (s) => { await person(s); await person(s, 'Party'); }],
  ['rows', 'viz.rows', { viewId: 'bar' }, 'this call (rows) lands no commit through the act door'],
  ['a hover', 'viz.hover', { viewId: null }, 'this call (hover) lands no commit through the act door'],
  ['clear_all with nothing in force', 'viz.clear_all', {}, 'this call (clear_all) lands no commit through the act door'],
];

describe('a call that lands no commit through the act door', () => {
  for (const [what, tool, args, why, readySession] of NOTHING) {
    it(`${what}: an approval and a decline are answered NOTHING_TO_APPROVE, record nothing, and the call still lands`, async () => {
      const s = fresh();
      await readySession?.(s);
      const prepared = ready(await portOf(s).prepare(tool, args));
      const before = recorded(s);
      const detail = `nothing to approve: an approval or a decline is recorded for a call that lands a commit through the act door, and ${why} — land it with no approval`;
      expect(await prepared.land({ approval: yes })).toEqual({ ok: false, reason: 'NOTHING_TO_APPROVE', detail });
      expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'NOTHING_TO_APPROVE', detail });
      expect(recorded(s)).toBe(before);
      // neither spent it: a plain land does what the call does
      const answer = await prepared.land();
      expect(answer).not.toHaveProperty('reason', 'NOTHING_TO_APPROVE');
      expect(answer).not.toHaveProperty('reason', 'DECLINED');
    });
  }

  it('open of a view already in front lands nothing, so it has nothing to approve', async () => {
    const s = fresh();
    const port = portOf(s);
    await port.call('viz.open', { viewId: 'scatter' });
    const prepared = ready(await port.prepare('viz.open', { viewId: 'scatter' }));
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: false, reason: 'NOTHING_TO_APPROVE' });
    expect(await prepared.land()).toMatchObject({ ok: true, landed: [] });
  });

  it('a call refused for its identity files its gap at the land, and has nothing to approve', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL, { toolCallId: '' }));
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: false, reason: 'NOTHING_TO_APPROVE' });
    expect(s.gaps()).toHaveLength(0);
    expect(await prepared.land()).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID', gap: { code: 'guard-failed' } });
  });

  it('a session the library did not build has no door for a decline, so its calls are not held for a yes or a no', async () => {
    const built = fresh();
    const foreign = new Proxy(built, {
      has: (target, key) => key !== declineAct && Reflect.has(target, key),
      get: (target, key) => {
        const value = Reflect.get(target, key, target) as unknown;
        return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
      },
    });
    const prepared = ready(await vizAsTools(foreign).prepare('viz.dispatch', FORMAL));
    const detail = 'nothing to approve: an approval or a decline is recorded for a call that lands a commit through the act door, and this session is not one the library built — land it with no approval';
    expect(await prepared.land({ approval: yes })).toEqual({ ok: false, reason: 'NOTHING_TO_APPROVE', detail });
    expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'NOTHING_TO_APPROVE', detail });
    expect(built.gaps()).toHaveLength(0);
    expect(await prepared.land()).toMatchObject({ ok: true });
  });
});

describe('decline', () => {
  const identity = { stream: 'held', generation: 'one', dataRevision: 'rows' };

  it('records one gap and one refused act, lands no commit, and answers DECLINED', async () => {
    const history = openOrderedHistory(fresh(), identity);
    const s = history.session;
    await person(s);
    const port = portOf(s);
    const prepared = ready(await port.prepare('viz.dispatch', FORMAL, CALL));
    const before = standing(s);
    const acts = history.length;
    const answer = prepared.decline({ by: 'user', approver: 'reviewer-7', reason: 'not this one' });
    expect(answer).toEqual({ ok: false, reason: 'DECLINED', detail: 'declined by user: "not this one"', declined: { by: 'user', reason: 'not this one' } });
    expect(Object.isFrozen(answer)).toBe(true);
    // the host's label is not in what a model may be handed: it is on the session's gap row
    expect(JSON.stringify(answer)).not.toContain('reviewer-7');
    expect(standing(s)).toBe(before);
    expect(s.gaps()).toEqual([expect.objectContaining({ code: 'declined', op: 'select', target: 'bar', detail: 'declined by user ("reviewer-7"): "not this one"' })]);
    expect(history.length).toBe(acts + 1);
    expect(history.at(acts)).toMatchObject({ kind: 'refused', op: 'select', code: 'declined', target: 'bar', by: 'agent', declinedBy: 'user', reason: 'not this one' });
    // the call it was asked in is kept beside the row
    const data = JSON.parse((await history.checkpoint()).body) as { declinedCalls: Record<string, unknown>; entries: { id: string; kind: string }[] };
    expect(data.declinedCalls).toEqual({ [data.entries.at(-1)!.id]: CALL });
    // the agent reads it where it reads what was not done: the count of gaps
    expect(await port.call('viz.whats_here', { of: ['gaps'] })).toMatchObject({ gaps: 1 });
  });

  it('once only: a second decline and every later land answer the first answer, and nothing more is recorded', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    const answer = prepared.decline({ by: 'user' });
    expect(answer).toEqual({ ok: false, reason: 'DECLINED', detail: 'declined by user', declined: { by: 'user' } });
    const after = recorded(s);
    expect(prepared.decline({ by: 'system', reason: 'another' })).toBe(answer);
    expect(await prepared.land()).toBe(answer);
    expect(await prepared.land({ approval: yes })).toBe(answer);
    expect(recorded(s)).toBe(after);
    expect(s.gaps()).toHaveLength(1);
    expect(s.log.records).toHaveLength(0);
  });

  it('a call already landed cannot be declined, and an approval it was not landed with is not dropped silently', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    const landed = prepared.land();
    // the land is in flight: the call is spent already
    expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'ALREADY_LANDED', detail: 'this call was landed before, so it cannot be declined: its answer is the one `land` gave, and nothing was recorded' });
    expect(await prepared.land({ approval: yes })).toEqual({ ok: false, reason: 'ALREADY_LANDED', detail: 'this call was landed before, without this approval: the approval is recorded nowhere, and nothing landed again' });
    expect(await landed).toMatchObject({ ok: true });
    expect(prepared.land()).toBe(landed);
    expect(s.gaps()).toHaveLength(0);
    expect(s.log.records).toHaveLength(1);
    expect(s.log.records[0]).not.toHaveProperty('approval');
  });

  it('a second land that states the approval the first stated, or none, answers the first one\'s promise', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    const first = prepared.land({ approval: yes });
    expect(prepared.land({ approval: { ...yes } })).toBe(first);
    expect(prepared.land()).toBe(first);
    expect(await prepared.land({ approval: { by: 'user', approver: 'someone-else' } })).toMatchObject({ ok: false, reason: 'ALREADY_LANDED' });
    expect(await prepared.land({ approval: { by: 'system', approver: 'reviewer-7' } })).toMatchObject({ ok: false, reason: 'ALREADY_LANDED' });
    await first;
    expect(s.log.records).toHaveLength(1);
    expect(s.log.records[0]!.approval).toEqual(yes);
  });

  it('does not depend on the position, and keeps a reason up to 300 characters', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    await person(s);
    expect(prepared.stale()).toBe(true);
    const answer = prepared.decline({ by: 'user', reason: 'n'.repeat(400) }) as { declined: { reason: string } };
    expect(answer.declined.reason).toBe('n'.repeat(300));
    expect(s.gaps()).toHaveLength(1);
    expect(s.log.records).toHaveLength(1);
  });

  it.each([
    ['nothing', undefined, 'decline must be an object that names who declined: { by, approver?, reason? }'],
    ['not an actor', { by: 'admin' }, 'decline.by must be one of user|agent|system'],
    ['an extra key', { by: 'user', commit: 's1' }, 'decline carries an unknown key'],
    ['a getter', Object.defineProperty({ by: 'user' }, 'reason', { enumerable: true, get: () => { throw new Error('ran'); } }), 'decline.reason must be plain data, not a getter'],
  ])('a decline that cannot be read (%s): PAYLOAD_INVALID, nothing recorded, and the call can still be declined or landed', async (_name, options, detail) => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', FORMAL));
    const before = recorded(s);
    expect(prepared.decline(options as never)).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail });
    expect(recorded(s)).toBe(before);
    expect(prepared.decline({ by: 'user' })).toMatchObject({ ok: false, reason: 'DECLINED' });
  });

  it('a group is declined once: under its first act\'s verb, with a target only when all its acts name one', async () => {
    const s = fresh();
    const port = portOf(s);
    await port.call('viz.dispatch', FORMAL);
    await port.call('viz.dispatch', MID);
    const before = standing(s);
    expect(ready(await port.prepare('viz.clear_all', {})).decline({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
    expect(ready(await port.prepare('viz.open', { viewId: 'scatter' })).decline({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
    expect(standing(s)).toBe(before);
    expect(s.gaps().map(({ code, op, target }) => ({ code, op, target }))).toEqual([
      { code: 'declined', op: 'select', target: undefined },
      { code: 'declined', op: 'navigate', target: 'layout:dashboard' },
    ]);
  });

  it('a declared analysis is declined under its name', async () => {
    const s = fresh();
    expect(ready(await portOf(s).prepare('viz.declare_analysis', { analysisId: 'correlation' })).decline({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
    expect(s.gaps()).toEqual([expect.objectContaining({ code: 'declined', op: 'analyze', target: 'correlation' })]);
  });
});

describe('stale', () => {
  it('is a read: false at the position the call was prepared at, true elsewhere, before or after the land', async () => {
    const s = fresh();
    await person(s);
    const shownAt = s.cursor()!;
    const port = portOf(s);
    const read = ready(await port.prepare('viz.whats_here', {}));
    const act = ready(await port.prepare('viz.dispatch', FORMAL));
    const before = recorded(s);
    for (let i = 0; i < 3; i++) expect([read.stale(), act.stale()]).toEqual([false, false]);
    expect(recorded(s)).toBe(before);
    await act.land();
    // its own commit moved the session: what was shown is no longer where it stands
    expect([read.stale(), act.stale()]).toEqual([true, true]);
    // back at the position, it is not stale: the stamp names the cursor
    expect(s.seek(shownAt, 'user').ok).toBe(true);
    expect([read.stale(), act.stale()]).toEqual([false, false]);
  });

  it('a relative step is stale too when the same step now leads elsewhere', async () => {
    const s = fresh();
    await person(s, 'Work');
    await person(s, 'Party');
    const [first, second] = s.log.records.map((r) => r.id);
    s.seek(first!, 'user');
    const port = portOf(s);
    const forward = ready(await port.prepare('viz.step', { to: 'forward' }));
    const named = ready(await port.prepare('viz.step', { to: second }));
    expect([forward.stale(), named.stale()]).toEqual([false, false]);
    // a person branches from here and comes back: the cursor is where it was, and forward leads to the new commit
    await person(s, 'Formal');
    s.seek(first!, 'user');
    expect(forward.stale()).toBe(true);
    // a step to a named commit is absolute: only the position counts
    expect(named.stale()).toBe(false);
  });

  it('a group knows the position its acts were read at', async () => {
    const s = fresh();
    const port = portOf(s);
    await port.call('viz.dispatch', FORMAL);
    const clear = ready(await port.prepare('viz.clear_all', {}));
    const open = ready(await port.prepare('viz.open', { viewId: 'scatter' }));
    expect([clear.stale(), open.stale()]).toEqual([false, false]);
    await person(s);
    expect([clear.stale(), open.stale()]).toEqual([true, true]);
  });
});

describe('no argument of any tool, and nothing in the host context, can state an approval', () => {
  const SMUGGLED = { approval: yes, approvedBy: 'user', approver: 'reviewer-7', options: { approval: yes }, land: { approval: yes } };
  const BASE: Record<string, Record<string, unknown>> = {
    'viz.dispatch': FORMAL,
    'viz.declare_analysis': { analysisId: 'correlation' },
    'viz.propose_chart': { id: 'p1', spec: { mark: 'point', encoding: { x: { field: 'price' }, y: { field: 'rating' } } } },
    'viz.fork': { fromCommitId: 's1' },
    'viz.bookmark': { label: 'here' },
    'viz.paths': { action: 'list' },
    'viz.clear_all': {},
    'viz.open': { viewId: 'scatter' },
    'viz.step': { to: 'back' },
    'viz.rows': { viewId: 'bar' },
    'viz.hover': { viewId: null },
    'viz.whats_here': {},
    'viz.why': { target: 'price' },
    'viz.compare': { a: 'main', b: 'main' },
    'viz.chart_kinds': {},
  };

  const LANDS = new Set(['viz.dispatch', 'viz.declare_analysis', 'viz.propose_chart', 'viz.clear_all', 'viz.open']);

  it('every tool on the menu, with the field smuggled into its arguments and its context', async () => {
    const names = portOf(fresh()).tools().map((tool) => tool.name);
    expect([...names].sort()).toEqual(Object.keys(BASE).sort());
    for (const name of [...names, 'viz.unknown_tool', 'viz.approve', 'viz.land']) {
      const s = fresh();
      await person(s);
      await person(s, 'Party');
      const port = portOf(s);
      const args = BASE[name] ?? {};
      const context = { ...CALL, approval: yes } as never;
      // as sent, inside the act, and as the only argument
      await port.call(name, { ...args, ...SMUGGLED }, context);
      await port.call(name, { ...args, cause: { requestedBy: 'agent', computedBy: 'agent', approval: yes } }, context);
      await port.call(name, args, context);
      const prepared = await port.prepare(name, { ...args, approval: yes }, context);
      if (prepared.status === 'ready') await prepared.land();
      // the calls that land a commit did land one, so the check below is of real records
      if (LANDS.has(name)) expect(s.log.records.length, name).toBeGreaterThan(2);
      for (const record of s.log.records) expect(record, name).not.toHaveProperty('approval');
      expect(JSON.stringify(s.log.records), name).not.toContain('reviewer-7');
      expect(s.gaps().filter((gap) => gap.code === 'declined'), name).toEqual([]);
    }
  });

  it('every ready call of the port hands both of the host\'s doors, frozen with the call', async () => {
    let seen = 0;
    for (const [name, args] of Object.entries(BASE)) {
      const s = fresh();
      await person(s);
      await person(s, 'Party');
      const prepared = await portOf(s).prepare(name, args, CALL);
      if (prepared.status !== 'ready') continue;
      seen += 1;
      expect([name, typeof prepared.stale, typeof prepared.decline]).toEqual([name, 'function', 'function']);
      expect(Object.isFrozen(prepared), name).toBe(true);
    }
    expect(seen).toBeGreaterThan(10);
  });

  it('a dispatch that names an approval among its arguments is refused or lands without it', async () => {
    const s = fresh();
    const answer = await portOf(s).call('viz.dispatch', { ...PARTY, approval: yes }) as VizToolResult;
    expect(s.log.records.every((r) => !('approval' in r))).toBe(true);
    expect(typeof answer['ok']).toBe('boolean');
  });
});
