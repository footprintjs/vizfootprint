/**
 * A HOST THAT HOLDS A CALL: `land({ approval })`, `stale()` and `decline(...)`.
 *
 * | case                                                 | what holds                                                           |
 * |------------------------------------------------------|----------------------------------------------------------------------|
 * | `land()`                                             | today's land: the same log as `call`, no approval anywhere           |
 * | `land({ approval })` of one act                      | the commit records `{ by, approver? }`                               |
 * | `land({ approval })` of a group (`clear_all`, `open`)| every commit of the group records it                                 |
 * | the session moved since prepare                      | `POSITION_MOVED`: one act lands nothing; a group keeps the steps it landed before the move, and says which |
 * | a session that requires an offer                     | the approved land stands at the position it was prepared at          |
 * | an approval that cannot be read                      | `PAYLOAD_INVALID`, nothing lands, the call can still be landed       |
 * | every tool on the menu, in one of two columns        | lands a commit: an approval on every commit, a decline as one gap and one act; lands none: `NOTHING_TO_APPROVE` for both, nothing recorded |
 * | `decline(...)`                                       | one gap, one `refused` act, no commit; `DECLINED`, once              |
 * | `land` after `decline`, `decline` after `land`       | the decline's answer; `ALREADY_LANDED` only when something landed    |
 * | `decline` after a land that landed nothing           | the no is recorded                                                   |
 * | the host's label for who approved or declined        | in no answer the agent can read: `by` only                           |
 * | `stale()`                                            | false until the session stands elsewhere; a read, any number of times |
 * | any argument of any tool, and the host context       | never produces the field                                             |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, readLandOptions, vizAsTools } from './index.js';
import type { VizPrepared, VizToolResult } from './index.js';
import { heldAt, readyCall } from './prepared.js';
import { actSentence, openHistoryReader, openOrderedHistory, type InteractionSession, type ReaderState, type ReaderStore } from '../session/index.js';
import { SURFACE_PARTS } from './surfaceParts.js';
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

describe('the one reader of what a host states at land', () => {
  it('reads no approval, an approval, and the refusal `land` answers for what it cannot read', async () => {
    expect(readLandOptions(undefined)).toEqual({ ok: true, approval: undefined });
    expect(readLandOptions({ type: 'click' })).toEqual({ ok: true, approval: undefined });
    expect(readLandOptions({ approval: yes })).toEqual({ ok: true, approval: yes });
    const unread = readLandOptions({ approval: { by: 'nobody' } });
    expect(unread).toEqual({ ok: false, refusal: { ok: false, reason: 'PAYLOAD_INVALID', detail: 'approval.by must be one of user|agent|system' } });
    // the port's own `land` answers that refusal, word for word
    const prepared = ready(await portOf(fresh()).prepare('viz.dispatch', FORMAL));
    expect(await prepared.land({ approval: { by: 'nobody' } } as never)).toEqual(unread.ok ? undefined : unread.refusal);
  });
});

const identity = { stream: 'held', generation: 'one', dataRevision: 'rows' };
const CHART = { id: 'p1', spec: { mark: 'point', encoding: { x: { field: 'price' }, y: { field: 'rating' } } } };
/** One act on `main`, then a path `side` of `steps` more, and the session back on `main`: an adopt of `side` replays them. */
async function aside(s: InteractionSession, steps = 1): Promise<void> {
  const first = await person(s, 'Formal');
  s.newPathAt((first as { commit: { id: string } }).commit.id, 'side', 'user');
  const acts = [MID, { verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category' }];
  for (const act of acts.slice(0, steps)) await s.dispatch({ ...act, cause: { requestedBy: 'user', computedBy: 'user' } } as never, { as: 'user' });
  s.switchPath('main', 'user');
}
const twoInForce = async (s: InteractionSession): Promise<void> => {
  await person(s, 'Formal');
  await s.dispatch({ ...MID, cause: { requestedBy: 'user', computedBy: 'user' } } as never, { as: 'user' });
};

/**
 * EVERY TOOL ON THE MENU, IN ONE OF TWO COLUMNS. A row is one call. `lands` is how many commits a plain `land()` of
 * it lands, and the test below reads that number from a run. A tool whose calls differ has a row for each kind.
 *
 * | lands a commit (a yes on every commit, a no as one gap and one act) | lands none (`NOTHING_TO_APPROVE`)                       |
 * |---------------------------------------------------------------------|---------------------------------------------------------|
 * | `dispatch` of an act that changes the picture                       | `dispatch` of a navigate to a view                      |
 * | `declare_analysis`                                                  | `fork`, `bookmark`                                      |
 * | `propose_chart` (two commits)                                       | `whats_here`, `why`, `compare`, `chart_kinds`           |
 * | `paths` adopt (one commit a replayed step)                          | `paths` list, switch, rename, new, archive, restore, discard |
 * | `clear_all` with something in force                                 | `clear_all` with nothing in force                       |
 * | `open` of a view not in front                                       | `open` of the view in front; `step`, `rows`, `hover`    |
 */
interface MenuCase {
  readonly what: string;
  readonly tool: string;
  readonly args: unknown;
  /** Commits a plain `land()` lands. */
  readonly lands: number;
  /** For a call that lands a commit: what a decline of it is filed under, and the gap's sentence after "declined by user". */
  readonly declined?: { readonly op: string; readonly target?: string; readonly what?: string };
  /** For a call that lands none: why, in the answer's words. */
  readonly why?: string;
  readonly setup?: (s: InteractionSession) => Promise<unknown>;
}
const MENU: readonly MenuCase[] = [
  { what: 'a dispatch of a selection', tool: 'viz.dispatch', args: FORMAL, lands: 1, declined: { op: 'select', target: 'bar' } },
  { what: 'a declared analysis', tool: 'viz.declare_analysis', args: { analysisId: 'correlation' }, lands: 1, declined: { op: 'analyze', target: 'correlation' } },
  { what: 'a chart proposal', tool: 'viz.propose_chart', args: CHART, lands: 2, declined: { op: 'proposeChart', target: 'p1' } },
  { what: 'an adopt of a path of one step', tool: 'viz.paths', args: { action: 'adopt', name: 'side' }, lands: 1, declined: { op: 'adoptPath', target: 'side' }, setup: (s) => aside(s) },
  { what: 'an adopt of a path of two steps', tool: 'viz.paths', args: { action: 'adopt', name: 'side' }, lands: 2, declined: { op: 'adoptPath', target: 'side' }, setup: (s) => aside(s, 2) },
  { what: 'clear_all with two selections in force', tool: 'viz.clear_all', args: {}, lands: 2, declined: { op: 'select', what: 'clear_all, 2 steps' }, setup: twoInForce },
  { what: 'clear_all with one selection in force', tool: 'viz.clear_all', args: {}, lands: 1, declined: { op: 'select', target: 'bar', what: 'clear_all, 1 step' }, setup: (s) => person(s, 'Formal') },
  { what: 'open of a view not in front', tool: 'viz.open', args: { viewId: 'scatter' }, lands: 2, declined: { op: 'navigate', target: 'layout:dashboard', what: 'open, 2 steps' } },

  { what: 'a read', tool: 'viz.whats_here', args: {}, lands: 0 },
  { what: 'why', tool: 'viz.why', args: { target: 'price' }, lands: 0 },
  { what: 'compare', tool: 'viz.compare', args: { a: 'main', b: 'main' }, lands: 0 },
  { what: 'a listing of chart kinds', tool: 'viz.chart_kinds', args: {}, lands: 0 },
  { what: 'a list of paths', tool: 'viz.paths', args: { action: 'list' }, lands: 0 },
  { what: 'a switch of path', tool: 'viz.paths', args: { action: 'switch', name: 'side' }, lands: 0, setup: (s) => aside(s) },
  { what: 'a rename of a path', tool: 'viz.paths', args: { action: 'rename', name: 'side', newName: 'other' }, lands: 0, setup: (s) => aside(s) },
  { what: 'a new path', tool: 'viz.paths', args: { action: 'new', commitId: 's1', name: 'third' }, lands: 0, setup: (s) => aside(s) },
  { what: 'an archive of a path', tool: 'viz.paths', args: { action: 'archive', name: 'side' }, lands: 0, setup: (s) => aside(s) },
  { what: 'a restore of a path', tool: 'viz.paths', args: { action: 'restore', name: 'side' }, lands: 0, setup: async (s) => { await aside(s); s.archivePath('side', { as: 'user' }); } },
  { what: 'a discard from a commit', tool: 'viz.paths', args: { action: 'discard', commitId: 's1' }, lands: 0, setup: twoInForce },
  { what: 'an adopt that names no path', tool: 'viz.paths', args: { action: 'adopt' }, lands: 0 },
  { what: 'a fork', tool: 'viz.fork', args: { fromCommitId: 's1' }, lands: 0, why: 'a fork lands no commit', setup: (s) => person(s) },
  { what: 'a bookmark', tool: 'viz.bookmark', args: { label: 'here' }, lands: 0, why: 'a bookmark lands no commit', setup: (s) => person(s) },
  { what: 'a dispatch of a navigate to a view', tool: 'viz.dispatch', args: { verb: 'navigate', viewId: 'bar' }, lands: 0, why: 'a navigate to a view lands no commit' },
  { what: 'a step', tool: 'viz.step', args: { to: 'back' }, lands: 0, setup: async (s) => { await person(s); await person(s, 'Party'); } },
  { what: 'rows', tool: 'viz.rows', args: { viewId: 'bar' }, lands: 0 },
  { what: 'a hover', tool: 'viz.hover', args: { viewId: null }, lands: 0 },
  { what: 'clear_all with nothing in force', tool: 'viz.clear_all', args: {}, lands: 0 },
  { what: 'open of the view in front', tool: 'viz.open', args: { viewId: 'scatter' }, lands: 0, setup: (s) => portOf(s).call('viz.open', { viewId: 'scatter' }) },
];

describe('every tool on the menu is in one of two columns: its call lands a commit, or it lands none', () => {
  /** A session with an ordered history open, made ready for the row. */
  const made = async (row: MenuCase) => {
    const history = openOrderedHistory(fresh(), identity);
    await row.setup?.(history.session);
    return { history, s: history.session, prepared: ready(await portOf(history.session).prepare(row.tool, row.args, CALL)) };
  };

  it('no tool of the menu is in neither column', () => {
    const names = portOf(fresh()).tools().map((tool) => tool.name);
    expect([...new Set(MENU.map((row) => row.tool))].sort()).toEqual([...names].sort());
  });

  for (const row of MENU) {
    it(`${row.what}: a plain land lands ${row.lands} commit${row.lands === 1 ? '' : 's'} (from a run)`, async () => {
      const { s, prepared } = await made(row);
      const before = s.log.records.length;
      await prepared.land();
      expect(s.log.records.length - before).toBe(row.lands);
      expect(JSON.stringify(s.log.records)).not.toContain('approval');
    });

    if (row.lands > 0) {
      it(`${row.what}: an approval is recorded on every commit it lands`, async () => {
        const { s, prepared } = await made(row);
        const before = s.log.records.length;
        expect(await prepared.land({ approval: yes })).not.toHaveProperty('reason');
        const landed = s.log.records.slice(before);
        expect(landed).toHaveLength(row.lands);
        expect(landed.map((r) => r.approval)).toEqual(landed.map(() => yes));
        expect(landed.map((r) => r.agentCall)).toEqual(landed.map(() => CALL));
        // nothing landed before it says anything of an approval
        for (const r of s.log.records.slice(0, before)) expect(r).not.toHaveProperty('approval');
      });

      it(`${row.what}: a decline is one gap and one refused act, and no commit`, async () => {
        const { history, s, prepared } = await made(row);
        const [before, acts, gaps] = [standing(s), history.length, s.gaps().length];
        const what = row.declined!.what === undefined ? '' : ` — ${row.declined!.what}`;
        expect(prepared.decline({ by: 'user', approver: 'reviewer-7', reason: 'not now' })).toEqual({ ok: false, reason: 'DECLINED', detail: `declined by user${what}: "not now"`, declined: { by: 'user', reason: 'not now' } });
        expect(standing(s)).toBe(before);
        expect(s.gaps().slice(gaps).map(({ code, op, target, detail }) => ({ code, op, target, detail }))).toEqual([
          { code: 'declined', op: row.declined!.op, target: row.declined!.target, detail: `declined by user ("reviewer-7")${what}: "not now"` },
        ]);
        expect(history.length).toBe(acts + 1);
        expect(history.at(acts)).toMatchObject({ kind: 'refused', code: 'declined', op: row.declined!.op, by: 'agent', declinedBy: 'user', reason: 'not now' });
        // the call it was asked in is kept beside the row
        const data = JSON.parse((await history.checkpoint()).body) as { declinedCalls: Record<string, unknown>; entries: { id: string }[] };
        expect(data.declinedCalls).toEqual({ [data.entries.at(-1)!.id]: CALL });
        // spent: a land answers the decline, and lands nothing
        expect(await prepared.land()).toMatchObject({ ok: false, reason: 'DECLINED' });
        expect(standing(s)).toBe(before);
      });
    } else {
      it(`${row.what}: an approval and a decline are answered NOTHING_TO_APPROVE, record nothing, and the call still lands`, async () => {
        const { s, prepared } = await made(row);
        const before = recorded(s);
        const detail = `nothing to approve: an approval or a decline is recorded for a call that lands a commit, and ${row.why ?? `this call (${row.tool.slice('viz.'.length)}) lands no commit`} — land it with no approval`;
        expect(await prepared.land({ approval: yes })).toEqual({ ok: false, reason: 'NOTHING_TO_APPROVE', detail });
        expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'NOTHING_TO_APPROVE', detail });
        expect(recorded(s)).toBe(before);
        // neither spent it: a plain land does what the call does
        const answer = await prepared.land();
        expect(answer).not.toHaveProperty('reason', 'NOTHING_TO_APPROVE');
        expect(answer).not.toHaveProperty('reason', 'DECLINED');
      });
    }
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
    const detail = 'nothing to approve: an approval or a decline is recorded for a call that lands a commit, and this session is not one the library built — land it with no approval';
    expect(await prepared.land({ approval: yes })).toEqual({ ok: false, reason: 'NOTHING_TO_APPROVE', detail });
    expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'NOTHING_TO_APPROVE', detail });
    expect(built.gaps()).toHaveLength(0);
    expect(await prepared.land()).toMatchObject({ ok: true });
  });
});

describe('decline', () => {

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
    // the land is in flight: what it lands is not known yet
    expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'ALREADY_LANDED', detail: 'this call is being landed and has not answered yet, so it cannot be declined now: nothing was recorded — ask again once `land` has answered' });
    expect(await prepared.land({ approval: yes })).toEqual({ ok: false, reason: 'ALREADY_LANDED', detail: 'the land of this call was started before, without this approval: the approval is recorded nowhere, and the call was not landed again' });
    expect(await landed).toMatchObject({ ok: true });
    expect(prepared.land()).toBe(landed);
    // it landed a commit: it cannot be declined
    expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'ALREADY_LANDED', detail: 'this call was landed before, so it cannot be declined: its answer is the one `land` gave, and nothing was recorded' });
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

  it('a group is declined once: under its first act\'s verb, with a target only when all its acts name one, and its sentence says the tool and its steps', async () => {
    const s = fresh();
    const port = portOf(s);
    await port.call('viz.dispatch', FORMAL);
    await port.call('viz.dispatch', MID);
    const before = standing(s);
    expect(ready(await port.prepare('viz.clear_all', {})).decline({ by: 'user', approver: 'reviewer-7', reason: 'not now' })).toMatchObject({ reason: 'DECLINED', detail: 'declined by user — clear_all, 2 steps: "not now"' });
    expect(ready(await port.prepare('viz.open', { viewId: 'scatter' })).decline({ by: 'user' })).toMatchObject({ reason: 'DECLINED', detail: 'declined by user — open, 2 steps' });
    expect(standing(s)).toBe(before);
    expect(s.gaps().map(({ code, op, target, detail }) => ({ code, op, target, detail }))).toEqual([
      { code: 'declined', op: 'select', target: undefined, detail: 'declined by user ("reviewer-7") — clear_all, 2 steps: "not now"' },
      { code: 'declined', op: 'navigate', target: 'layout:dashboard', detail: 'declined by user — open, 2 steps' },
    ]);
  });

  it('the history the agent reads says what was declined in the gap row\'s own words: the tool and its steps', async () => {
    const history = openOrderedHistory(fresh(), identity);
    const s = history.session;
    await twoInForce(s);
    const port = portOf(s);
    const acts = history.length;
    ready(await port.prepare('viz.clear_all', {}, CALL)).decline({ by: 'user', reason: 'keep' });
    ready(await port.prepare('viz.open', { viewId: 'scatter' }, CALL)).decline({ by: 'user' });
    ready(await port.prepare('viz.dispatch', PARTY, CALL)).decline({ by: 'user', reason: 'keep' });
    expect(s.gaps().map((gap) => gap.detail)).toEqual(['declined by user — clear_all, 2 steps: "keep"', 'declined by user — open, 2 steps', 'declined by user: "keep"']);
    expect(history.at(acts)).toMatchObject({ kind: 'refused', op: 'select', code: 'declined', declinedBy: 'user', reason: 'keep', what: 'clear_all, 2 steps' });
    expect([acts, acts + 1, acts + 2].map((at) => actSentence(history.at(at)!))).toEqual([
      'agent: was declined by user: clear_all, 2 steps, because "keep"',
      'agent: was declined by user: open, 2 steps',
      // one act is named by its own verb and target, and carries no `what`
      'agent: was declined by user: select on bar, because "keep"',
    ]);
    expect(history.at(acts + 2)).not.toHaveProperty('what');
  });

  it('a declared analysis is declined under its name', async () => {
    const s = fresh();
    expect(ready(await portOf(s).prepare('viz.declare_analysis', { analysisId: 'correlation' })).decline({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
    expect(s.gaps()).toEqual([expect.objectContaining({ code: 'declined', op: 'analyze', target: 'correlation' })]);
  });
});

/** Land one act of a person right after the session's next landed act, before whoever asked for that act goes on. */
function personActsAfterNextAct(s: InteractionSession): void {
  const real = s.dispatch.bind(s);
  let armed = true;
  (s as { dispatch: InteractionSession['dispatch'] }).dispatch = async (action, options) => {
    const answer = await real(action, options);
    if (armed && answer.ok) {
      armed = false;
      await real({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause: { requestedBy: 'user', computedBy: 'user' } }, { as: 'user' });
    }
    return answer;
  };
}

describe('a no after a yes the session refused: ALREADY_LANDED only when something of the call landed', () => {
  const MOVED = /^the session moved since this call was prepared or last landed a step/;

  it.each([
    ['one act', 'viz.dispatch', FORMAL, undefined, { op: 'select', target: 'bar', detail: 'declined by user' }],
    ['a chart proposal', 'viz.propose_chart', CHART, undefined, { op: 'proposeChart', target: 'p1', detail: 'declined by user' }],
    ['an adopt', 'viz.paths', { action: 'adopt', name: 'side' }, (s: InteractionSession) => aside(s, 2), { op: 'adoptPath', target: 'side', detail: 'declined by user' }],
    ['a group', 'viz.clear_all', {}, twoInForce, { op: 'select', target: undefined, detail: 'declined by user — clear_all, 2 steps' }],
  ] as const)('%s: prepare, the session moves, the approved land answers POSITION_MOVED, and the decline is then recorded', async (_name, tool, args, setup, gap) => {
    const history = openOrderedHistory(fresh(), identity);
    const s = history.session;
    await setup?.(s);
    const prepared = ready(await portOf(s).prepare(tool, args, CALL));
    await person(s, 'Work');
    const before = standing(s);
    const refused = await prepared.land({ approval: yes });
    expect(refused).toMatchObject({ ok: false, reason: 'POSITION_MOVED', detail: expect.stringMatching(MOVED) });
    expect(standing(s)).toBe(before);
    expect(prepared.stale()).toBe(true);
    // another approval is not taken as recorded either: the refusal says nothing was done
    expect(await prepared.land({ approval: { by: 'system' } })).toBe(refused);
    const [acts, gaps] = [history.length, s.gaps().length];
    expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'DECLINED', detail: gap.detail, declined: { by: 'user' } });
    expect(s.gaps().slice(gaps).map(({ code, op, target, detail }) => ({ code, op, target, detail }))).toEqual([{ code: 'declined', ...gap }]);
    expect(history.length).toBe(acts + 1);
    expect(history.at(acts)).toMatchObject({ kind: 'refused', code: 'declined', declinedBy: 'user' });
    expect(standing(s)).toBe(before);
    expect(prepared.stale()).toBe(true);
    // declined once: every later land answers the decline
    expect(await prepared.land({ approval: yes })).toMatchObject({ reason: 'DECLINED' });
  });

  it('any refusal of the session that landed nothing leaves the call open to a decline', async () => {
    const s = fresh();
    const prepared = ready(await portOf(s).prepare('viz.dispatch', { verb: 'select', viewId: 'nowhere', field: 'category', value: 'Formal' }));
    expect(await prepared.land()).toMatchObject({ ok: false, gap: { code: 'needs-view' } });
    expect(prepared.decline({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
    expect(s.gaps().map((gap) => gap.code)).toEqual(['needs-view', 'declined']);
  });

  it('a group that landed a step before the session moved under it: that step stays, with the approval, the answer says so, and it cannot be declined', async () => {
    const s = fresh();
    await twoInForce(s);
    const prepared = ready(await portOf(s).prepare('viz.clear_all', {}));
    personActsAfterNextAct(s);
    const before = s.log.records.length;
    const answer = await prepared.land({ approval: yes });
    expect(answer).toMatchObject({ ok: false, reason: 'POSITION_MOVED', left: 1, cleared: [{ viewId: 'bar' }] });
    const landed = s.log.records.slice(before);
    expect(landed.map((r) => [r.cause.requestedBy, r.approval])).toEqual([['agent', yes], ['user', undefined]]);
    expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'ALREADY_LANDED', detail: 'this call was landed before, so it cannot be declined: its answer is the one `land` gave, and nothing was recorded' });
    expect(s.gaps().filter((gap) => gap.code === 'declined')).toEqual([]);
  });

  it('an adopt a person acts under: the step landed stays, with the approval, the rest is reported not applied, and it cannot be declined', async () => {
    const s = fresh();
    await aside(s, 2);
    const prepared = ready(await portOf(s).prepare('viz.paths', { action: 'adopt', name: 'side' }, CALL));
    personActsAfterNextAct(s);
    const before = s.log.records.length;
    const answer = await prepared.land({ approval: yes }) as { steps: { applied: boolean; landedAs?: string; skippedReason?: string }[] };
    expect(answer).toMatchObject({ ok: true, applied: 1, skipped: 1 });
    expect(answer.steps.map((step) => step.applied)).toEqual([true, false]);
    expect(answer.steps[1]!.skippedReason).toMatch(/^asOf o-\w+ is stale — the position moved since whats_here answered/);
    expect(s.log.records.slice(before).map((r) => [r.id === answer.steps[0]!.landedAs, r.approval])).toEqual([[true, yes], [false, undefined]]);
    expect(prepared.decline({ by: 'user' })).toMatchObject({ ok: false, reason: 'ALREADY_LANDED' });
  });

  it('an adopt that applied no step landed nothing: it can still be declined', async () => {
    const s = fresh();
    const first = await person(s, 'Formal');
    s.newPathAt((first as { commit: { id: string } }).commit.id, 'side', 'user');
    s.switchPath('main', 'user');
    const prepared = ready(await portOf(s).prepare('viz.paths', { action: 'adopt', name: 'side' }));
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: true, applied: 0, steps: [] });
    expect(prepared.decline({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
    expect(s.gaps().map(({ code, op, target }) => ({ code, op, target }))).toEqual([{ code: 'declined', op: 'adoptPath', target: 'side' }]);
  });

  it('a land that failed with an error: what it landed is not known, so it cannot be declined', async () => {
    const s = fresh();
    const prepared = ready(readyCall('dispatch', () => { throw new Error('the engine went away'); }, heldAt(s, { asked: { by: 'agent', op: 'select', target: 'bar' } })));
    await expect(prepared.land()).rejects.toThrow('the engine went away');
    expect(prepared.decline({ by: 'user' })).toEqual({ ok: false, reason: 'ALREADY_LANDED', detail: 'the land of this call failed with an error, so what it landed is not known and it cannot be declined: nothing was recorded' });
    expect(s.gaps()).toEqual([]);
  });
});

describe('a chart proposal and an adopt, held', () => {
  it('a proposal the session moved under: POSITION_MOVED, neither commit lands, and with no approval it lands as before', async () => {
    const s = fresh();
    const port = portOf(s);
    const [approved, plain] = [ready(await port.prepare('viz.propose_chart', CHART)), ready(await port.prepare('viz.propose_chart', CHART))];
    await person(s);
    const before = standing(s);
    expect(await approved.land({ approval: yes })).toEqual({ ok: false, reason: 'POSITION_MOVED', left: 1,
      detail: 'the session moved since this call was prepared or last landed a step (it expected o-root, it stands at o-s1), so nothing was done — prepare the call again' });
    expect(standing(s)).toBe(before);
    expect(await plain.land()).toMatchObject({ ok: true, chartId: 'p1' });
    expect(s.log.records).toHaveLength(3);
  });

  it('any other refusal of an approved proposal, or of an approved adopt, is the session\'s own answer', async () => {
    const s = fresh();
    const port = portOf(s);
    expect(await ready(await port.prepare('viz.propose_chart', { id: 'p2', spec: { mark: 'point', encoding: { x: { field: 'nowhere' } } } })).land({ approval: yes })).toMatchObject({ ok: false, gap: { code: 'chart-hypothesis-rejected' } });
    expect(await ready(await port.prepare('viz.paths', { action: 'adopt', name: 'nowhere' })).land({ approval: yes })).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'adoptPath' } });
    expect(s.log.records).toHaveLength(0);
  });

  it('a proposal with no id is declined under no target', async () => {
    const s = fresh();
    expect(ready(await portOf(s).prepare('viz.propose_chart', { spec: CHART.spec })).decline({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
    expect(s.gaps().map(({ code, op, target }) => ({ code, op, target }))).toEqual([{ code: 'declined', op: 'proposeChart', target: undefined }]);
  });

  it('an adopt the session moved under before it began: POSITION_MOVED, and no step is sent', async () => {
    const s = fresh();
    await aside(s, 2);
    const prepared = ready(await portOf(s).prepare('viz.paths', { action: 'adopt', name: 'side' }));
    await person(s, 'Work');
    const before = standing(s);
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: false, reason: 'POSITION_MOVED', left: 1 });
    expect(standing(s)).toBe(before);
  });

  describe('through a port that pages path events', () => {
    const paging = (s: InteractionSession) => {
      const grant = Object.freeze({ session: s, reader: 'reader', revision: s.revision, overviewPartSizes: true, pathEvents: true } as const);
      return vizAsTools(s, { overviewMaxBytes: 1_000_000, pathEventPaging: true, readPosition: () => grant });
    };

    it('an adopt takes an approval and a decline; every other action has nothing to approve', async () => {
      const s = fresh();
      await aside(s);
      const port = paging(s);
      expect(ready(await port.prepare('viz.paths', { action: 'adopt', name: 'side' })).decline({ by: 'user' })).toMatchObject({ reason: 'DECLINED' });
      const before = s.log.records.length;
      expect(await ready(await port.prepare('viz.paths', { action: 'adopt', name: 'side' })).land({ approval: yes })).toMatchObject({ ok: true, applied: 1 });
      expect(s.log.records.slice(before).map((r) => r.approval)).toEqual([yes]);
      for (const args of [{ action: 'list' }, { action: 'events' }, { action: 'adopt' }, { action: 'adopt', name: 7 }]) {
        expect(await ready(await port.prepare('viz.paths', args)).land({ approval: yes }), JSON.stringify(args)).toMatchObject({ ok: false, reason: 'NOTHING_TO_APPROVE' });
      }
    });

    it('arguments that cannot be read as plain data state no adopt: a getter is not run', async () => {
      const s = fresh();
      await aside(s);
      const port = paging(s);
      let ran = 0;
      const getter = Object.defineProperty({ name: 'side' }, 'action', { enumerable: true, get: () => { ran += 1; return 'adopt'; } });
      const hostile = new Proxy({}, { getOwnPropertyDescriptor: () => { throw new Error('ran'); } });
      for (const args of [getter, hostile]) {
        const prepared = await port.prepare('viz.paths', args);
        if (prepared.status === 'ready') expect(await prepared.land({ approval: yes })).toMatchObject({ ok: false, reason: 'NOTHING_TO_APPROVE' });
      }
      expect(ran).toBe(0);
      expect(JSON.stringify(s.log.records)).not.toContain('approval');
    });
  });
});

describe('the host\'s label for who approved or declined never reaches the agent', () => {
  const LABEL = 'label-only-the-host-reads';
  const labelled = { by: 'user', approver: LABEL } as const;

  it('no answer the agent can read holds it, after approved lands and after declines; the log, the gap row and the checkpoint do', async () => {
    const session = fresh();
    const history = openOrderedHistory(session, identity);
    let state: ReaderState | undefined;
    const store: ReaderStore = { transaction: (_key, apply) => apply({ read: () => state, write: (next) => { state = next; }, accepted: () => undefined, rememberAcceptance: () => {} }) };
    const acts = { session, reader: 'local-agent', revision: '1', allows: () => true };
    const reader = openHistoryReader(history, store, () => acts);
    const port = vizAsTools(session, { gestures: GESTURES, chartKinds: true, acts: reader, selectionActors: true });
    const read: [string, unknown][] = [];
    const answered = async (name: string, answer: unknown): Promise<void> => { read.push([name, await answer]); };
    const here = async (args: Record<string, unknown> = {}) => port.call('viz.whats_here', args);
    const start = (await here())['asOf'] as string;

    // approved lands of every kind of call that takes one, and a decline of each
    await aside(session, 2);
    const calls: readonly (readonly [string, unknown])[] = [
      ['viz.dispatch', PARTY], ['viz.declare_analysis', { analysisId: 'correlation' }], ['viz.clear_all', {}], ['viz.open', { viewId: 'scatter' }],
      ['viz.propose_chart', CHART], ['viz.paths', { action: 'adopt', name: 'side' }],
    ];
    for (const [tool, args] of calls) {
      const declined = ready(await port.prepare(tool, args, CALL));
      await answered(`${tool} declined`, declined.decline({ ...labelled, reason: 'not now' }));
      await answered(`${tool} landed after its decline`, declined.land());
      const approved = ready(await port.prepare(tool, args, CALL));
      const answer = await approved.land({ approval: labelled });
      expect(answer, tool).not.toHaveProperty('reason');
      await answered(`${tool} approved`, answer);
      await answered(`${tool} landed again`, approved.land({ approval: { by: 'system', approver: LABEL } }));
      await answered(`${tool} declined after it landed`, approved.decline(labelled));
    }
    // an approved land the session refused, and its answers
    const moved = ready(await port.prepare('viz.dispatch', FORMAL));
    await person(session, 'Work');
    await answered('moved', moved.land({ approval: labelled }));
    await answered('a label that cannot be read', ready(await port.prepare('viz.dispatch', FORMAL)).land({ approval: { by: 'nobody', approver: LABEL } as never }));
    await answered('a read asked to hold one', ready(await port.prepare('viz.whats_here', {})).land({ approval: labelled }));

    // every read the agent has
    await answered('whats_here', here());
    for (const { part } of SURFACE_PARTS) await answered(`whats_here ${part}`, here({ of: [part] }));
    await answered('whats_here since the start', here({ since: start }));
    expect(reader.qualify()).toBe('ready');
    await answered('the ordered acts page', port.call('viz.whats_here', { of: ['acts'] }, { toolCallId: 'call-8', historyDeliveryId: reader.issue()! }));
    for (const record of session.log.records) await answered(`why ${record.id}`, port.call('viz.why', { target: record.id }));
    await answered('why a column', port.call('viz.why', { target: 'price' }));
    await answered('compare', port.call('viz.compare', { a: 'main', b: 'side' }));
    for (const action of ['list', 'events']) await answered(`paths ${action}`, port.call('viz.paths', { action, includeArchived: true }));
    await answered('chart kinds', port.call('viz.chart_kinds', {}));
    await answered('rows', port.call('viz.rows', { viewId: 'bar' }));
    await answered('hover', port.call('viz.hover', { viewId: null }));
    for (const to of ['back', 'forward', session.log.records[0]!.id]) await answered(`step ${to}`, port.call('viz.step', { to }));
    await answered('bookmark', port.call('viz.bookmark', { label: 'here' }));
    await answered('fork', port.call('viz.fork', { fromCommitId: session.log.records[0]!.id }));

    expect(read.length).toBeGreaterThan(80);
    // the reads are real ones: the acts page holds the declined acts, and the delta is a delta
    const of = (name: string): Record<string, unknown> => read.find(([asked]) => asked === name)![1] as Record<string, unknown>;
    const page = of('the ordered acts page') as { status: string; acts: { kind: string; code?: string; declinedBy?: string }[] };
    expect(page.status).toBe('ready');
    expect(page.acts.filter((act) => act.kind === 'refused' && act.code === 'declined').map((act) => act.declinedBy)).toEqual(calls.map(() => 'user'));
    expect(of('whats_here since the start')['since']).toMatchObject({ served: 'delta' });
    expect(read.filter(([, answer]) => JSON.stringify(answer).includes(LABEL)).map(([name]) => name)).toEqual([]);
    // who KIND approved is said: the commit an approved dispatch answers with carries `by`, and nothing else of it
    const dispatched = read.find(([name]) => name === 'viz.dispatch approved')![1] as { commit: { approval: unknown } };
    expect(dispatched.commit.approval).toEqual({ by: 'user' });
    const analysed = read.find(([name]) => name === 'viz.declare_analysis approved')![1] as { analysis: { commit: { approval: unknown } } };
    expect(analysed.analysis.commit.approval).toEqual({ by: 'user' });

    // the label is the host's: on the commits in the log, in the sentence of a declined gap, and in a checkpoint
    const approvedRecords = session.log.records.filter((record) => record.approval !== undefined);
    expect(approvedRecords.length).toBeGreaterThanOrEqual(9);
    for (const record of approvedRecords) expect(record.approval).toEqual(labelled);
    const declinedGaps = session.gaps().filter((gap) => gap.code === 'declined');
    expect(declinedGaps).toHaveLength(calls.length);
    for (const gap of declinedGaps) expect(gap.detail).toContain(`declined by user ("${LABEL}")`);
    expect((await history.checkpoint()).body).toContain(LABEL);
  });

  it('a commit with no label is answered as it is, the same object\'s bytes as before the rule', async () => {
    const [approved, plain] = [fresh(), fresh()];
    const answer = await ready(await portOf(approved).prepare('viz.dispatch', FORMAL)).land({ approval: { by: 'user' } }) as { commit: Record<string, unknown> };
    const before = await portOf(plain).call('viz.dispatch', FORMAL) as { commit: Record<string, unknown> };
    expect(answer.commit).toBe(approved.log.records[0]);
    const { approval, ts: _a, ...rest } = answer.commit;
    const { ts: _b, ...same } = before.commit;
    expect(approval).toEqual({ by: 'user' });
    expect(JSON.stringify(rest)).toBe(JSON.stringify(same));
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

  /** Commits each tool's call lands in the session made below (two acts of a person first), from the run. */
  const LANDS: Record<string, number> = { 'viz.dispatch': 1, 'viz.declare_analysis': 1, 'viz.propose_chart': 2, 'viz.clear_all': 1, 'viz.open': 2 };
  const twoActs = async (): Promise<InteractionSession> => {
    const s = fresh();
    await person(s);
    await person(s, 'Party');
    return s;
  };
  /** What the tool says it takes, as its refusal lists it. */
  const takes = (s: InteractionSession, name: string): string => Object.keys((portOf(s).tools().find((tool) => tool.name === name)!.inputSchema as { properties: object }).properties).join(', ');

  it('the table below names every tool on the menu', () => {
    expect(portOf(fresh()).tools().map((tool) => tool.name).sort()).toEqual(Object.keys(BASE).sort());
  });

  for (const [name, args] of Object.entries(BASE)) {
    it(`${name}: the field among its arguments is its stated refusal, word for word, and nothing is recorded`, async () => {
      for (const [field, value] of Object.entries(SMUGGLED)) {
        const s = await twoActs();
        const before = recorded(s);
        const sent = { ...args, [field]: value };
        const detail = `${name} does not take the argument "${field}". It takes only: ${takes(s, name)}. The call was refused and nothing was changed.`;
        expect(await portOf(s).call(name, sent, CALL), field).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail });
        expect(await portOf(s).prepare(name, sent, CALL), field).toEqual({ status: 'refused', result: { ok: false, reason: 'PAYLOAD_INVALID', detail } });
        expect(recorded(s), field).toBe(before);
      }
    });

    it(`${name}: the field in the host context reaches the land, and no record it lands holds it`, async () => {
      const context = { ...CALL, approval: yes, approver: 'reviewer-7', approvedBy: 'user', land: { approval: yes } } as never;
      for (const land of ['call', 'prepare'] as const) {
        const s = await twoActs();
        const before = s.log.records.length;
        if (land === 'call') await portOf(s).call(name, args, context);
        else await ready(await portOf(s).prepare(name, args, context)).land();
        const landed = s.log.records.slice(before);
        // from the run: the calls that land a commit did land it, so the checks below are of real records
        expect(landed.length, land).toBe(LANDS[name] ?? 0);
        for (const record of landed) {
          expect(record, land).not.toHaveProperty('approval');
          // the call it was asked in is the two keys the context may state, and nothing else of it
          expect(record.agentCall, land).toEqual(CALL);
        }
        expect(JSON.stringify(s.log.records), land).not.toContain('reviewer-7');
        expect(s.gaps().filter((gap) => gap.code === 'declined'), land).toEqual([]);
      }
    });
  }

  it('a name that is not on the menu is refused, whatever it is called', async () => {
    for (const name of ['viz.unknown_tool', 'viz.approve', 'viz.land', 'viz.decline']) {
      const s = await twoActs();
      const before = recorded(s);
      expect(await portOf(s).call(name, { approval: yes }, { ...CALL, approval: yes } as never), name).toMatchObject({ ok: false, reason: 'UNKNOWN_TOOL' });
      expect(recorded(s), name).toBe(before);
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

  it.each([
    ['approval', yes],
    ['approvedBy', 'user'],
    ['approver', 'reviewer-7'],
    ['options', { approval: yes }],
    ['land', { approval: yes }],
    ['cause', { requestedBy: 'agent', computedBy: 'agent', approval: yes }],
    ['as', 'user'],
  ])('a dispatch that names `%s` among its arguments is refused in these words, and nothing lands', async (field, value) => {
    const s = fresh();
    const answer = await portOf(s).call('viz.dispatch', { ...PARTY, [field]: value }) as VizToolResult;
    expect(answer).toEqual({
      ok: false,
      reason: 'PAYLOAD_INVALID',
      detail: `viz.dispatch does not take the argument "${field}". It takes only: verb, viewId, field, value, seed, walk, values, exclude, range, window, target, source, kind, channels, response, mapping, asOf, onClear, fold, note, analysisId, fromCommitId, label, channel, slot, record, proposal, bindings, fields, intent. The call was refused and nothing was changed.`,
    });
    expect(s.log.records).toEqual([]);
    expect(s.gaps()).toEqual([]);
    // the same act with no such argument lands, with no approval
    expect(await portOf(s).call('viz.dispatch', PARTY)).toMatchObject({ ok: true });
    expect(s.log.records).toHaveLength(1);
    expect(s.log.records[0]).not.toHaveProperty('approval');
  });
});
