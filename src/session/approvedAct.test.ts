/**
 * A PERSON'S YES OR NO BESIDE AN ACT, AT THE SESSION'S DOORS.
 *
 * | case                                             | what holds                                                              |
 * |--------------------------------------------------|-------------------------------------------------------------------------|
 * | no approval stated                               | the log is byte for byte what it was before the option existed          |
 * | an approval beside an act of every landing door  | the commit records `{ by, approver? }`, and nothing else of the option  |
 * | an approval that cannot be read                  | a refusal value (`guard-failed`); no commit, cursor or revision moves    |
 * | an approval beside an act that lands no commit   | refused in words; the approval is never dropped                         |
 * | an approval that names a position (`asOf`)       | judged at the door and again at the commit; never recorded              |
 * | a session that requires an offer                 | the approval's position stands as the act's offer                       |
 * | a rebuild of the same log                        | keeps the approval                                                      |
 * | a new act that replays an old one                | carries none                                                            |
 * | a decline                                        | exactly one gap and one `refused` act; no commit, cursor or revision    |
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import { buildDashboard, layerAddress, type DashboardDef } from '../def/index.js';
import { makeNetworkDef, NETWORK_RELATIONS } from '../def/network.fixture.js';
import { serializeLog } from '../log/index.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import { actTarget, approvalOf, commitFree, cutReason, declineAct, declinedCall, declinedDetail, readApproved, readDecline, DECLINE_REASON_MAX_CHARACTERS, NO_COMMIT_TO_APPROVE, type DeclineOwner } from './approvedAct.js';
import { openOrderedHistory, restoreOrderedHistory, type DispatchAction, type InteractionSession } from './index.js';

const cause: Cause = { requestedBy: 'agent', computedBy: 'agent' };
const yes = { by: 'user', approver: 'reviewer-7' } as const;
const dresses = (options?: Parameters<ReturnType<typeof buildDashboard>['createSession']>[0]): InteractionSession => buildDashboard(makeDashboardDef()).createSession(options);
const WALKS: DashboardDef['capabilities'] = [{ viewId: 'net', canProbe: true, encodings: ['point', 'interval', 'match', 'neighbourhood'] }];
const network = (): InteractionSession => buildDashboard(makeNetworkDef(undefined, { relations: NETWORK_RELATIONS, capabilities: WALKS })).createSession();
const EDGES = layerAddress('net', 'edges');
const pick = (value = 'Formal'): DispatchAction => ({ verb: 'select', viewId: 'bar', field: 'category', value, cause });
const identity = { stream: 'yes', generation: 'one', dataRevision: 'rows' };

/** What must not move when an act is refused or declined. */
const standing = (s: InteractionSession) => ({ log: serializeLog(s.log.records), head: s.head, cursor: s.cursor(), paths: s.paths({ includeArchived: true }), revision: s.revision });

describe('the reader of the act door\'s option', () => {
  it('reads none, an approval, and an approval with the position its approver was shown', () => {
    expect(readApproved(undefined)).toEqual({ ok: true, approved: undefined });
    expect(readApproved({ by: 'user' })).toEqual({ ok: true, approved: { approval: { by: 'user' } } });
    expect(readApproved({ ...yes, asOf: 'o-s1' })).toEqual({ ok: true, approved: { approval: yes, asOf: 'o-s1' } });
    expect(readApproved({ by: 'nobody' })).toEqual({ ok: false, detail: 'approval.by must be one of user|agent|system' });
  });

  it('gives a commit its key only when someone approved', () => {
    expect(approvalOf(undefined)).toEqual({});
    expect(Object.keys(approvalOf(undefined))).toEqual([]);
    expect(approvalOf({ approval: yes, asOf: 'o-s1' })).toEqual({ approval: yes });
  });

  it('names what an act is about: its view, its analysis, its link\'s source, its note\'s subject', () => {
    expect(actTarget(pick())).toBe('bar');
    expect(actTarget({ verb: 'analyze', analysisId: 'correlation', cause })).toBe('correlation');
    expect(actTarget({ verb: 'link', source: 'bar', kind: 'point', target: 'scatter', response: 'none', cause })).toBe('bar');
    expect(actTarget({ verb: 'annotate', target: 'scatter', note: 'n', cause })).toBe('scatter');
    expect(actTarget({ verb: 'fork', cause } as DispatchAction)).toBeUndefined();
  });

  it('says which acts can land no commit, from their shape alone', () => {
    expect(commitFree({ verb: 'fork', cause } as DispatchAction)).toBe('a fork');
    expect(commitFree({ verb: 'bookmark', cause } as DispatchAction)).toBe('a bookmark');
    expect(commitFree({ verb: 'navigate', viewId: 'bar', cause })).toBe('a navigate to a view');
    expect(commitFree({ verb: 'navigate', viewId: 7, cause } as unknown as DispatchAction)).toBe('a navigate to a view');
    expect(commitFree({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus', cause })).toBeUndefined();
    expect(commitFree({ verb: 'navigate', viewId: 'scatter', window: { x: [50, 60] }, cause })).toBeUndefined();
    expect(commitFree(pick())).toBeUndefined();
  });
});

describe('the reader of a decline', () => {
  it('reads who declined, the host\'s label and the reason', () => {
    expect(readDecline({ by: 'user' })).toEqual({ ok: true, decline: { by: 'user' } });
    expect(readDecline({ by: 'user', approver: 'reviewer-7', reason: 'not this one' })).toEqual({ ok: true, decline: { by: 'user', approver: 'reviewer-7', reason: 'not this one' } });
    // an empty reason is none
    expect(readDecline({ by: 'system', reason: '' })).toEqual({ ok: true, decline: { by: 'system' } });
    expect(readDecline({ by: 'user', approver: undefined, reason: undefined })).toEqual({ ok: true, decline: { by: 'user' } });
  });

  it('cuts a reason at the bound of a declared meaning, by characters, never inside one', () => {
    expect(DECLINE_REASON_MAX_CHARACTERS).toBe(300);
    expect(cutReason('short')).toBe('short');
    expect(cutReason('x'.repeat(301))).toBe('x'.repeat(300));
    // each of these is one character of two UTF-16 units
    const wide = '\u{1F600}'.repeat(301);
    expect([...cutReason(wide)]).toHaveLength(300);
    expect(cutReason(wide)).toBe('\u{1F600}'.repeat(300));
    const read = readDecline({ by: 'user', reason: 'y'.repeat(400) });
    expect(read.ok && read.decline.reason).toBe('y'.repeat(300));
  });

  it.each([
    ['nothing', undefined, 'decline must be an object that names who declined: { by, approver?, reason? }'],
    ['null', null, 'decline must be an object that names who declined: { by, approver?, reason? }'],
    ['a list', ['user'], 'decline must be an object that names who declined: { by, approver?, reason? }'],
    ['text', 'user', 'decline must be an object that names who declined: { by, approver?, reason? }'],
    ['no actor', {}, 'decline.by must be one of user|agent|system'],
    ['an actor the library does not know', { by: 'admin' }, 'decline.by must be one of user|agent|system'],
    ['an empty label', { by: 'user', approver: '' }, 'decline.approver, if present, must be text of 1 to 256 characters'],
    ['a label too long', { by: 'user', approver: 'a'.repeat(257) }, 'decline.approver, if present, must be text of 1 to 256 characters'],
    ['a reason that is not text', { by: 'user', reason: 7 }, 'decline.reason, if present, must be text'],
    ['an unknown key', { by: 'user', commit: 's1' }, 'decline carries an unknown key'],
    ['a symbol key', { by: 'user', [Symbol('x')]: 1 }, 'decline carries an unknown key'],
    ['a getter', Object.defineProperty({ by: 'user' }, 'reason', { enumerable: true, get: () => { throw new Error('ran'); } }), 'decline.reason must be plain data, not a getter'],
    ['a trap that throws', new Proxy({}, { ownKeys: () => { throw new Error('ran'); } }), 'decline could not be read as plain data'],
  ])('%s is a sentence, never a throw', (_name, raw, detail) => {
    expect(readDecline(raw)).toEqual({ ok: false, detail });
  });

  it('says what was declined when it was not one act: the tool and its steps, before the reason', () => {
    expect(declinedCall('clear_all', 2)).toBe('clear_all, 2 steps');
    expect(declinedCall('open', 1)).toBe('open, 1 step');
    expect(declinedDetail({ by: 'user', what: 'clear_all, 2 steps' })).toBe('declined by user — clear_all, 2 steps');
    expect(declinedDetail({ by: 'user', approver: 'reviewer-7', what: 'clear_all, 2 steps', reason: 'not now' })).toBe('declined by user ("reviewer-7") — clear_all, 2 steps: "not now"');
  });

  it('says who declined once, the label and the reason each quoted', () => {
    expect(declinedDetail({ by: 'user' })).toBe('declined by user');
    expect(declinedDetail({ by: 'user', approver: 'reviewer-7' })).toBe('declined by user ("reviewer-7")');
    expect(declinedDetail({ by: 'user', reason: 'not "this" one' })).toBe('declined by user: "not \\"this\\" one"');
    expect(declinedDetail({ by: 'agent', approver: 'a "b"', reason: 'line\nbreak' })).toBe('declined by agent ("a \\"b\\""): "line\\nbreak"');
  });
});

describe('no approval stated', () => {
  it('writes the log it wrote before the option existed', async () => {
    const s = dresses();
    await s.dispatch(pick(), { as: 'agent', agentCall: { toolCallId: 'call-1' } });
    await s.dispatch({ verb: 'annotate', target: 'scatter', note: 'a note', cause });
    const records = JSON.parse(serializeLog(s.log.records)) as Record<string, unknown>[];
    expect(serializeLog(s.log.records)).not.toContain('approval');
    // the keys, in the order the release before this one wrote them
    expect(Object.keys(records[0]!)).toEqual(['id', 'parent', 'agentCall', 'viewId', 'actorMeta', 'kind', 'field', 'value', 'clientViewIds', 'predicateSQL', 'cause', 'ts']);
    for (const record of s.log.records) expect(record).not.toHaveProperty('approval');
  });
});

/** Every door that lands a commit, with an act it lands. `prepare` readies the session first, when the act needs it. */
const LANDING: readonly (readonly [string, () => InteractionSession, (s: InteractionSession) => Promise<DispatchAction> | DispatchAction])[] = [
  ['point', dresses, () => pick()],
  ['match', dresses, () => ({ verb: 'select', viewId: 'cluster', field: 'category', values: ['Party'], cause })],
  ['a clear', dresses, async (s) => { await s.dispatch(pick()); return { verb: 'select', viewId: 'bar', field: 'category', value: null, cause } as DispatchAction; }],
  ['interval', dresses, () => ({ verb: 'filter', viewId: 'scatter', field: 'price', range: [50, 60], cause })],
  ['cell', dresses, () => ({ verb: 'select', viewId: 'scatter', fields: ['price', 'rating'], values: [[50, 70], [1, 2]], cause })],
  ['neighbourhood', network, () => ({ verb: 'select', viewId: EDGES, field: 'source', seed: 'cold', cause } as DispatchAction)],
  ['annotate', dresses, () => ({ verb: 'annotate', target: 'scatter', note: 'worth a look', cause })],
  ['link', dresses, () => ({ verb: 'link', source: 'bar', kind: 'point', target: 'scatter', response: 'none', cause })],
  ['layout note', dresses, () => ({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus', cause })],
  ['window', dresses, () => ({ verb: 'navigate', viewId: 'scatter', window: { x: [50, 60] }, cause })],
  ['reencode', dresses, () => ({ verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category', cause })],
  ['reencode of several channels', dresses, () => ({ verb: 'reencode', viewId: 'scatter', bindings: { x: 'rating', y: 'price' }, cause } as DispatchAction)],
  ['describe', dresses, () => ({ verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: 'the words', author: { kind: 'human' } }, cause } as DispatchAction)],
  ['propose', dresses, () => ({ verb: 'describe', viewId: 'note:n1', slot: 'caption', proposal: true, record: { text: 'proposed words', author: { kind: 'human' } }, cause } as DispatchAction)],
  ['analyze', dresses, () => ({ verb: 'analyze', analysisId: 'correlation', cause })],
];

describe('an approval beside an act', () => {
  for (const [door, make, act] of LANDING) {
    it(`${door}: the commit records who approved, as the host stated it`, async () => {
      const s = make();
      const action = await act(s);
      const before = s.log.records.length;
      const stamp = (await s.overview()).asOf;
      const answer = await s.dispatch(action, { as: 'agent', agentCall: { toolCallId: 'call-1' }, approval: { ...yes, asOf: stamp } });
      expect(answer.ok, JSON.stringify(answer)).toBe(true);
      expect(s.log.records).toHaveLength(before + 1);
      const record = s.log.records.at(-1)!;
      // the position was judged and is not kept: the record holds who approved, and the host's label
      expect(record.approval).toEqual(yes);
      expect(Object.isFrozen(record.approval)).toBe(true);
      // the key sits beside the call's identity, before everything the act itself says
      expect(Object.keys(record).slice(0, 4)).toEqual(['id', 'parent', 'agentCall', 'approval']);
      expect(JSON.stringify(record)).not.toContain(stamp);
    });

    it(`${door}: an approval that names another position lands nothing`, async () => {
      const s = make();
      const action = await act(s);
      const before = standing(s);
      const answer = await s.dispatch(action, { as: 'agent', approval: { ...yes, asOf: 'o-s99' } });
      expect(answer.ok).toBe(false);
      if (!answer.ok) expect(answer.rejection).toMatchObject({ code: 'stale-offer', op: action.verb, detail: expect.stringContaining('asOf o-s99 is stale — the position moved since whats_here answered; the current position is ') });
      expect(standing(s)).toEqual(before);
    });
  }

  it('an approval with no label, and one that names no position, land as stated', async () => {
    const s = dresses();
    expect((await s.dispatch(pick(), { approval: { by: 'user' } })).ok).toBe(true);
    expect(s.log.records[0]!.approval).toEqual({ by: 'user' });
    expect((await s.dispatch(pick('Party'), { approval: { by: 'system', approver: 'policy-3' } })).ok).toBe(true);
    expect(s.log.records[1]!.approval).toEqual({ by: 'system', approver: 'policy-3' });
  });

  it('what the host handed in is copied: changing it afterwards changes nothing recorded', async () => {
    const s = dresses();
    const stated = { by: 'user', approver: 'reviewer-7' };
    await s.dispatch(pick(), { approval: stated as { by: 'user'; approver: string } });
    stated.approver = 'someone-else';
    expect(s.log.records[0]!.approval).toEqual(yes);
  });

  it('the answer to the act carries the commit with its approval', async () => {
    const s = dresses();
    const answer = await s.dispatch(pick(), { approval: yes });
    expect(answer.ok && answer.commit?.approval).toEqual(yes);
  });

  it('never enters from the act itself', async () => {
    const s = dresses();
    const answer = await s.dispatch({ ...pick(), approval: yes } as unknown as DispatchAction, { as: 'agent' });
    expect(answer.ok).toBe(true);
    expect(s.log.records[0]).not.toHaveProperty('approval');
    expect(serializeLog(s.log.records)).not.toContain('reviewer-7');
  });
});

describe('an approval that cannot be read', () => {
  it.each([
    ['not an object', 'user', 'approval must be an object that names who approved: { by, approver? }'],
    ['null', null, 'approval must be an object that names who approved: { by, approver? }'],
    ['no actor', { approver: 'reviewer-7' }, 'approval.by must be one of user|agent|system'],
    ['an actor the library does not know', { by: 'admin' }, 'approval.by must be one of user|agent|system'],
    ['a label out of bounds', { by: 'user', approver: 'a'.repeat(257) }, 'approval.approver, if present, must be text of 1 to 256 characters'],
    ['an empty position', { by: 'user', asOf: '' }, 'approval.asOf, if present, must be the position stamp the approver was shown'],
    ['an extra key', { by: 'user', commit: 's1' }, 'approval carries an unknown key'],
    ['a getter', Object.defineProperty({}, 'by', { enumerable: true, get: () => 'user' }), 'approval.by must be plain data, not a getter'],
    ['a trap that throws', new Proxy({}, { ownKeys: () => { throw new Error('ran'); } }), 'approval could not be read as plain data'],
  ])('%s: a refusal value, and nothing lands', async (_name, approval, detail) => {
    const s = dresses();
    const before = standing(s);
    const answer = await s.dispatch(pick(), { as: 'agent', approval: approval as never });
    expect(answer).toMatchObject({ ok: false, verb: 'select', rejection: { code: 'guard-failed', op: 'select', detail } });
    expect(standing(s)).toEqual(before);
    expect(s.gaps()).toHaveLength(1);
    // the same act, sent without the bad option, still lands
    expect((await s.dispatch(pick())).ok).toBe(true);
  });
});

describe('an approval beside an act that lands no commit', () => {
  it.each([
    ['a fork', { verb: 'fork', fromCommitId: 's1', cause } as DispatchAction, undefined],
    ['a bookmark', { verb: 'bookmark', label: 'here', cause } as DispatchAction, undefined],
    ['a navigate to a view', { verb: 'navigate', viewId: 'bar', cause } as DispatchAction, 'bar'],
  ])('%s is refused in words, and the approval is not dropped', async (what, action, target) => {
    const s = dresses();
    await s.dispatch(pick());
    const before = standing(s);
    const answer = await s.dispatch(action, { as: 'agent', approval: yes });
    expect(answer).toMatchObject({ ok: false, rejection: { code: 'guard-failed', op: action.verb, detail: NO_COMMIT_TO_APPROVE(what) } });
    if (!answer.ok) expect(answer.rejection.target).toBe(target);
    expect(standing(s)).toEqual(before);
    // without one it does what it always did
    expect((await s.dispatch(action, { as: 'agent' })).ok).toBe(true);
  });

  it('a reset of a window that is not set lands nothing, so it is refused with an approval and answered without one', async () => {
    const s = dresses();
    const reset: DispatchAction = { verb: 'navigate', viewId: 'scatter', window: { x: null }, cause };
    const before = standing(s);
    const answer = await s.dispatch(reset, { approval: yes });
    expect(answer).toMatchObject({ ok: false, rejection: { code: 'guard-failed', op: 'navigate', target: 'scatter', detail: NO_COMMIT_TO_APPROVE('a reset of a window that is not set') } });
    expect(standing(s)).toEqual(before);
    expect(await s.dispatch(reset)).toMatchObject({ ok: true, navigatedTo: 'scatter' });
    expect(s.log.records).toHaveLength(0);
  });

  it('the sentence says where an approval is recorded and what to do', () => {
    expect(NO_COMMIT_TO_APPROVE('a fork')).toBe('an approval is recorded on the commit an act lands, and a fork lands none — send it without one');
  });
});

describe('an approval that names the position its approver was shown', () => {
  /** Two acts under one approval position, in flight together: the doors that read the engine before their commit. */
  const TOGETHER: readonly (readonly [string, () => InteractionSession, DispatchAction, DispatchAction])[] = [
    ['point', dresses, pick('Formal'), pick('Party')],
    ['window', dresses, { verb: 'navigate', viewId: 'scatter', window: { x: [50, 60] }, cause }, { verb: 'navigate', viewId: 'scatter', window: { x: [60, 70] }, cause }],
    ['reencode', dresses, { verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category', cause }, { verb: 'reencode', viewId: 'bar', channel: 'color', field: 'category', cause }],
    ['reencode of several channels', dresses, { verb: 'reencode', viewId: 'scatter', bindings: { x: 'rating', y: 'price' }, cause } as DispatchAction, { verb: 'reencode', viewId: 'scatter', bindings: { x: 'price', y: 'price' }, cause } as DispatchAction],
    ['describe', dresses, { verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: 'one', author: { kind: 'human' } }, cause } as DispatchAction, { verb: 'describe', viewId: 'note:n2', slot: 'caption', record: { text: 'two', author: { kind: 'human' } }, cause } as DispatchAction],
    ['propose', dresses, { verb: 'describe', viewId: 'note:n1', slot: 'caption', proposal: true, record: { text: 'one', author: { kind: 'human' } }, cause } as DispatchAction, { verb: 'describe', viewId: 'note:n2', slot: 'caption', proposal: true, record: { text: 'two', author: { kind: 'human' } }, cause } as DispatchAction],
    ['analyze', dresses, { verb: 'analyze', analysisId: 'correlation', cause }, { verb: 'analyze', analysisId: 'regression', cause }],
  ];
  for (const [door, make, a, b] of TOGETHER) {
    it(`${door}: two approved acts shown at one position, in flight together — one lands, the other is refused at its commit`, async () => {
      const s = make();
      const asOf = (await s.overview()).asOf;
      const answers = await Promise.all([a, b].map((act) => s.dispatch(act, { approval: { ...yes, asOf } })));
      expect(answers.map((r) => r.ok), JSON.stringify(answers)).toEqual([true, false]);
      const second = answers[1]!;
      if (!second.ok) expect(second.rejection).toMatchObject({ code: 'stale-offer', detail: `asOf ${asOf} is stale — the position moved since whats_here answered; the current position is o-s1` });
      expect(s.log.records).toHaveLength(1);
      expect(s.log.records[0]!.approval).toEqual(yes);
    });

    it(`${door}: the same two approved acts naming no position are bound to the position they read: the second is refused`, async () => {
      const s = make();
      const answers = await Promise.all([a, b].map((act) => s.dispatch(act, { approval: yes })));
      expect(answers.map((r) => r.ok), JSON.stringify(answers)).toEqual([true, false]);
      expect(s.log.records.map((r) => r.approval)).toEqual([yes]);
    });
  }

  it('accepting and declining a proposal: judged again before the commit', async () => {
    for (const settle of ['accept', 'decline'] as const) {
      const s = dresses();
      const proposed = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', proposal: true, record: { text: 'proposed', author: { kind: 'human' } }, cause } as DispatchAction);
      expect(proposed.ok).toBe(true);
      const proposal = (proposed as { commit: { id: string } }).commit.id;
      const act = (settle === 'accept'
        ? { verb: 'describe', viewId: 'note:n1', slot: 'caption', accept: proposal, cause }
        : { verb: 'describe', viewId: 'note:n1', slot: 'caption', decline: { proposal, reason: 'not yet' }, cause }) as DispatchAction;
      const asOf = (await s.overview()).asOf;
      const answers = await Promise.all([s.dispatch(act, { approval: { ...yes, asOf } }), s.dispatch(pick(), { approval: { ...yes, asOf } })]);
      // exactly one of the two lands, with its approval; the other is refused as stale
      expect(answers.filter((r) => r.ok)).toHaveLength(1);
      const refused = answers.find((r) => !r.ok)!;
      if (!refused.ok) expect(refused.rejection.code).toBe('stale-offer');
      expect(s.log.records).toHaveLength(2);
      expect(s.log.records[1]!.approval).toEqual(yes);

      const alone = dresses();
      const again = await alone.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', proposal: true, record: { text: 'proposed', author: { kind: 'human' } }, cause } as DispatchAction);
      const id = (again as { commit: { id: string } }).commit.id;
      const settled = await alone.dispatch((settle === 'accept'
        ? { verb: 'describe', viewId: 'note:n1', slot: 'caption', accept: id, cause }
        : { verb: 'describe', viewId: 'note:n1', slot: 'caption', decline: { proposal: id, reason: 'not yet' }, cause }) as DispatchAction, { approval: yes });
      expect(settled.ok, JSON.stringify(settled)).toBe(true);
      expect(alone.log.records.at(-1)!.approval).toEqual(yes);
    }
  });

  it('an accept reads the engine before its commit: an act that lands meanwhile leaves it refused, and nothing of it lands', async () => {
    const s = dresses();
    const proposed = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', proposal: true, record: { text: 'proposed', author: { kind: 'human' } }, cause } as DispatchAction);
    const proposal = (proposed as { commit: { id: string } }).commit.id;
    const asOf = (await s.overview()).asOf;
    // a layout note's door is synchronous, so it lands while the accept still waits for the columns
    const answers = await Promise.all([
      s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', accept: proposal, cause } as DispatchAction, { approval: { ...yes, asOf } }),
      s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus', cause }, { approval: { ...yes, asOf } }),
    ]);
    expect(answers.map((r) => r.ok), JSON.stringify(answers)).toEqual([false, true]);
    const refused = answers[0]!;
    if (!refused.ok) expect(refused.rejection.code).toBe('stale-offer');
    expect(s.log.records.map((r) => r.kind)).toHaveLength(2);
    // the proposal is still open: the accept left nothing
    expect((await s.overview()).asOf).not.toBe(asOf);
    expect(await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', accept: proposal, cause } as DispatchAction, { approval: yes })).toMatchObject({ ok: true });
  });

  it('a decline of a proposal awaits nothing between the door and its commit: of two shown at one position, the first lands', async () => {
    const s = dresses();
    const proposed = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', proposal: true, record: { text: 'proposed', author: { kind: 'human' } }, cause } as DispatchAction);
    const proposal = (proposed as { commit: { id: string } }).commit.id;
    const asOf = (await s.overview()).asOf;
    const answers = await Promise.all([
      s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', decline: { proposal, reason: 'not yet' }, cause } as DispatchAction, { approval: { ...yes, asOf } }),
      s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus', cause }, { approval: { ...yes, asOf } }),
    ]);
    expect(answers.map((r) => r.ok), JSON.stringify(answers)).toEqual([true, false]);
    const refused = answers[1]!;
    if (!refused.ok) expect(refused.rejection.code).toBe('stale-offer');
    expect(s.log.records).toHaveLength(2);
    expect(s.log.records[1]!.approval).toEqual(yes);
  });

  it('in a session that requires no offer, an approved act that names none is refused as it always was', async () => {
    const s = dresses();
    const asOf = (await s.overview()).asOf;
    const nowhere: DispatchAction = { verb: 'select', viewId: 'nowhere', field: 'category', value: 'Formal', cause };
    const plain = await s.dispatch(nowhere);
    const approved = await s.dispatch(nowhere, { approval: { ...yes, asOf } });
    expect(plain).toMatchObject({ ok: false, rejection: { code: 'needs-view' } });
    expect(approved).toMatchObject({ ok: false, rejection: { code: 'needs-view' } });
    if (!plain.ok && !approved.ok) expect(approved.rejection.detail).toBe(plain.rejection.detail);
  });

  it('stands as the act\'s offer in a session that requires one, and the act\'s own offer is still judged', async () => {
    const s = dresses({ requireOffer: true });
    // no offer, no approval: refused, as before
    expect(await s.dispatch(pick())).toMatchObject({ ok: false, rejection: { code: 'stale-offer' } });
    const asOf = (await s.overview()).asOf;
    // an approval that names no position is no offer
    expect(await s.dispatch(pick(), { approval: yes })).toMatchObject({ ok: false, rejection: { code: 'stale-offer' } });
    expect((await s.dispatch(pick(), { approval: { ...yes, asOf } })).ok).toBe(true);
    // the act's own stale offer is refused whatever the approval says
    const now = (await s.overview()).asOf;
    expect(await s.dispatch({ ...pick('Party'), asOf } as DispatchAction, { approval: { ...yes, asOf: now } })).toMatchObject({ ok: false, rejection: { code: 'stale-offer' } });
    expect(await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [50, 60], cause }, { approval: { ...yes, asOf: now } })).toMatchObject({ ok: true });
    expect(s.log.records.map((r) => r.approval)).toEqual([yes, yes]);
  });
});

describe('a rebuild keeps the approval; a new act that replays an old one carries none', () => {
  it('a replay of the same log keeps it exactly', async () => {
    const s = dresses();
    await s.dispatch(pick(), { as: 'agent', agentCall: { toolCallId: 'call-1' }, approval: yes });
    await s.dispatch(pick('Party'), { as: 'agent' });
    const cold = dresses();
    expect((await cold.replay(serializeLog(s.log.records))).ok).toBe(true);
    expect(cold.log.records.map((r) => r.approval)).toEqual([yes, undefined]);
    expect(cold.log.records[1]).not.toHaveProperty('approval');
  });

  it('a checkpoint of an ordered history restores it', async () => {
    const history = openOrderedHistory(dresses(), identity);
    await history.session.dispatch(pick(), { as: 'agent', approval: yes });
    const { body, sha256 } = await history.checkpoint();
    const cold = await restoreOrderedHistory(dresses, identity, body, sha256);
    expect(cold.session.log.records[0]!.approval).toEqual(yes);
  });

  it('bringing a commit over to another path lands a new act with no approval', async () => {
    const s = dresses();
    const first = await s.dispatch(pick(), { as: 'user' });
    const second = await s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category', cause }, { as: 'agent', approval: yes });
    const approved = (second as { commit: { id: string } }).commit.id;
    expect(s.newPathAt((first as { commit: { id: string } }).commit.id, 'receiving').ok).toBe(true);
    const brought = await s.bringOver(approved, { as: 'user' });
    expect(brought.ok, JSON.stringify(brought)).toBe(true);
    const replayed = s.log.records.at(-1)!;
    expect(replayed.cause.replayedFrom).toBe(approved);
    expect(replayed).not.toHaveProperty('approval');
    // the original keeps what was stated of it
    expect(s.log.records.find((r) => r.id === approved)!.approval).toEqual(yes);
  });

  it('adopting a path replays its steps as new acts with no approval', async () => {
    const s = dresses();
    const first = await s.dispatch(pick(), { as: 'user' });
    const fork = (first as { commit: { id: string } }).commit.id;
    await s.dispatch(pick('Work'), { as: 'user' });
    expect(s.newPathAt(fork, 'side').ok).toBe(true);
    await s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category', cause }, { as: 'agent', approval: yes });
    const approved = s.head!;
    expect(s.switchPath('main').ok).toBe(true);
    const adopted = await s.adoptPath('side');
    expect(adopted.ok && adopted.applied).toBe(1);
    const replayed = s.log.records.at(-1)!;
    expect(replayed.cause.replayedFrom).toBe(approved);
    expect(replayed).not.toHaveProperty('approval');
  });
});

/** The position stamp a reader is shown. */
const stampOf = async (s: InteractionSession): Promise<string> => (await s.overview()).asOf;

/** A side path of two steps, and the session back on `main`: an adopt of `side` replays both. */
async function twoStepsAside(s: InteractionSession): Promise<void> {
  const first = await s.dispatch(pick(), { as: 'user' });
  expect(s.newPathAt((first as { commit: { id: string } }).commit.id, 'side').ok).toBe(true);
  await s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category', cause }, { as: 'user' });
  await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100], cause }, { as: 'user' });
  expect(s.switchPath('main').ok).toBe(true);
}

/** Land one act of a person right after the session's next landed act, before whoever asked for that act goes on. */
function personActsAfterNextAct(s: InteractionSession): void {
  const real = s.dispatch.bind(s);
  let armed = true;
  (s as { dispatch: InteractionSession['dispatch'] }).dispatch = async (action, options) => {
    const answer = await real(action, options);
    if (armed && answer.ok) {
      armed = false;
      await real(pick('Party'), { as: 'user' });
    }
    return answer;
  };
}

describe('an approval beside an adopted path', () => {
  it('is recorded on every commit the adopt lands, and the originals keep what was stated of them', async () => {
    const s = dresses();
    await twoStepsAside(s);
    const before = s.log.records.length;
    const adopted = await s.adoptPath('side', { as: 'agent', agentCall: { toolCallId: 'call-3' }, approval: { ...yes, asOf: await stampOf(s) } });
    expect(adopted).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    const landed = s.log.records.slice(before);
    expect(landed).toHaveLength(2);
    expect(landed.map((r) => r.approval)).toEqual([yes, yes]);
    expect(landed.map((r) => r.agentCall)).toEqual([{ toolCallId: 'call-3' }, { toolCallId: 'call-3' }]);
    for (const original of s.log.records.slice(0, before)) expect(original).not.toHaveProperty('approval');
    expect(serializeLog(s.log.records)).not.toContain('asOf');
  });

  it('with an approval that names no position, every step lands with it', async () => {
    const s = dresses();
    await twoStepsAside(s);
    expect(await s.adoptPath('side', { approval: { by: 'system' } })).toMatchObject({ ok: true, applied: 2 });
    expect(s.log.records.slice(-2).map((r) => r.approval)).toEqual([{ by: 'system' }, { by: 'system' }]);
  });

  it('an approval that cannot be read: a refusal value, and nothing lands', async () => {
    const s = dresses();
    await twoStepsAside(s);
    const before = standing(s);
    expect(await s.adoptPath('side', { as: 'agent', approval: { by: 'nobody' } as never })).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'adoptPath', target: 'side', detail: 'approval.by must be one of user|agent|system' } });
    expect(standing(s)).toEqual(before);
  });

  it('the session stands elsewhere than the approver was shown: refused whole at the door, in the words of a moved position', async () => {
    const history = openOrderedHistory(dresses(), identity);
    const s = history.session;
    await twoStepsAside(s);
    const shown = await stampOf(s);
    await s.dispatch(pick('Work'), { as: 'user' });
    const [before, acts] = [standing(s), history.length];
    const answer = await s.adoptPath('side', { as: 'agent', approval: { ...yes, asOf: shown } });
    expect(answer).toMatchObject({ ok: false, gap: { code: 'stale-offer', op: 'adoptPath', target: 'side', detail: `asOf ${shown} is stale — the position moved since whats_here answered; the current position is ${await stampOf(s)}` } });
    expect(standing(s)).toEqual(before);
    // the refusal is one gap and its one side act, as every refusal is
    expect(s.gaps().map((gap) => gap.code)).toEqual(['stale-offer']);
    expect(history.length).toBe(acts + 1);
    expect(history.at(acts)).toMatchObject({ kind: 'refused', op: 'adoptPath', code: 'stale-offer', by: 'agent' });
  });

  it('a person acts between its two steps: the first stays landed with the approval, the second is not sent, and the answer says both', async () => {
    const s = dresses();
    await twoStepsAside(s);
    const before = s.log.records.length;
    personActsAfterNextAct(s);
    const answer = await s.adoptPath('side', { as: 'agent', approval: { ...yes, asOf: await stampOf(s) } });
    expect(answer).toMatchObject({ ok: true, applied: 1, skipped: 1 });
    const steps = (answer as unknown as { steps: { applied: boolean; landedAs?: string; skippedReason?: string }[] }).steps;
    expect(steps.map((step) => step.applied)).toEqual([true, false]);
    // the adopt's first step, then the person's act: nothing of the second step
    const landed = s.log.records.slice(before);
    expect(landed.map((r) => [r.id === steps[0]!.landedAs, r.approval, r.cause.requestedBy])).toEqual([[true, yes, 'agent'], [false, undefined, 'user']]);
    expect(steps[1]!.skippedReason).toBe(`asOf o-${steps[0]!.landedAs} is stale — the position moved since whats_here answered; the current position is o-${landed[1]!.id}`);
  });

  it('a person acts after its first of three steps: the third is reported in the same words and never sent', async () => {
    const s = dresses();
    const first = await s.dispatch(pick(), { as: 'user' });
    expect(s.newPathAt((first as { commit: { id: string } }).commit.id, 'side').ok).toBe(true);
    await s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category', cause }, { as: 'user' });
    await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100], cause }, { as: 'user' });
    await s.dispatch({ verb: 'annotate', target: 'scatter', note: 'a note', cause }, { as: 'user' });
    expect(s.switchPath('main').ok).toBe(true);
    personActsAfterNextAct(s);
    const answer = await s.adoptPath('side', { as: 'agent', approval: { ...yes, asOf: await stampOf(s) } }) as unknown as { steps: { applied: boolean; skippedReason?: string; conflicts: string[] }[] };
    expect(answer.steps.map((step) => step.applied)).toEqual([true, false, false]);
    expect(answer.steps[2]).toEqual({ commitId: expect.any(String), applied: false, conflicts: [], skippedReason: answer.steps[1]!.skippedReason });
    // one refusal was filed: the step that met the moved position. The step never sent files none
    expect(s.gaps().filter((gap) => gap.code === 'stale-offer')).toHaveLength(1);
  });

  it('with no approval, a person acting between the steps stops it too: the adopt is bound to the position it read', async () => {
    const s = dresses();
    await twoStepsAside(s);
    const before = s.log.records.length;
    personActsAfterNextAct(s);
    const answer = await s.adoptPath('side', { as: 'agent' }) as unknown as { applied: number; steps: { applied: boolean; landedAs?: string; skippedReason?: string }[] };
    expect(answer).toMatchObject({ ok: true, applied: 1, skipped: 1 });
    const landed = s.log.records.slice(before);
    expect(landed.map((r) => r.cause.requestedBy)).toEqual(['agent', 'user']);
    expect(answer.steps[1]!.skippedReason).toBe(`the history moved while this act ran: it read the session at o-${answer.steps[0]!.landedAs}, and the session now stands at o-${landed[1]!.id}, so the steps it adopted stay landed and the rest of the path was not adopted — run it again`);
    expect(s.gaps().filter((gap) => gap.code === 'stale-offer')).toHaveLength(1);
    expect(serializeLog(s.log.records)).not.toContain('approval');
  });
});

describe('an approval beside a chart proposal', () => {
  const chart = (id = 'p1') => ({ id, spec: { mark: 'point', encoding: { x: { field: 'price' }, y: { field: 'rating' } } } });

  it('is recorded on both commits the proposal lands', async () => {
    const s = dresses();
    const answer = await s.proposeChart(chart(), { as: 'agent', agentCall: { toolCallId: 'call-4' }, approval: { ...yes, asOf: await stampOf(s) } });
    expect(answer.ok).toBe(true);
    expect(s.log.records).toHaveLength(2);
    expect(s.log.records.map((r) => r.approval)).toEqual([yes, yes]);
    expect(serializeLog(s.log.records)).not.toContain('asOf');
  });

  it('with no approval the two commits say nothing of one', async () => {
    const s = dresses();
    expect((await s.proposeChart(chart(), { as: 'agent' })).ok).toBe(true);
    expect(serializeLog(s.log.records)).not.toContain('approval');
  });

  it('an approval that cannot be read: a refusal value, and nothing lands', async () => {
    const s = dresses();
    const before = standing(s);
    expect(await s.proposeChart(chart(), { as: 'agent', approval: { by: 'user', commit: 's1' } as never })).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'proposeChart', target: 'p1', detail: 'approval carries an unknown key' } });
    expect(standing(s)).toEqual(before);
  });

  it('the session stands elsewhere than the approver was shown: refused at the door, and nothing lands', async () => {
    const s = dresses();
    const shown = await stampOf(s);
    await s.dispatch(pick(), { as: 'user' });
    const before = standing(s);
    expect(await s.proposeChart(chart(), { as: 'agent', approval: { ...yes, asOf: shown } })).toMatchObject({ ok: false, gap: { code: 'stale-offer', op: 'proposeChart', target: 'p1', detail: `asOf ${shown} is stale — the position moved since whats_here answered; the current position is o-s1` } });
    expect(standing(s)).toEqual(before);
  });

  it('an act that lands while the proposal reads its columns: judged again before the two commits, and neither lands', async () => {
    const s = dresses();
    const shown = await stampOf(s);
    // a layout note's door is synchronous, so it lands while the proposal still waits for the columns
    const note = (): DispatchAction => ({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus', cause: { requestedBy: 'user', computedBy: 'user' } });
    const [proposal, act] = await Promise.all([s.proposeChart(chart(), { as: 'agent', approval: { ...yes, asOf: shown } }), s.dispatch(note(), { as: 'user' })]);
    expect(act.ok).toBe(true);
    expect(proposal).toMatchObject({ ok: false, gap: { code: 'stale-offer', op: 'proposeChart', target: 'p1', detail: `asOf ${shown} is stale — the position moved since whats_here answered; the current position is o-s1` } });
    expect(s.log.records).toHaveLength(1);
    expect(s.charts()).toEqual([]);
    // the same two with no approval: the proposal is bound to the position it read its columns at, and is refused too
    const plain = dresses();
    const both = await Promise.all([plain.proposeChart(chart(), { as: 'agent' }), plain.dispatch(note(), { as: 'user' })]);
    expect(both.map((r) => r.ok)).toEqual([false, true]);
    expect(both[0]).toMatchObject({ gap: { code: 'stale-offer', op: 'proposeChart', detail: 'the history moved while this act ran: it read the session at o-root, and the session now stands at o-s1, so nothing landed — run it again' } });
    expect(plain.log.records).toHaveLength(1);
  });
});

describe('a decline', () => {
  const door = (s: InteractionSession) => (s as InteractionSession & DeclineOwner)[declineAct].bind(s);

  it('files exactly one gap and one refused act, and moves nothing', async () => {
    const history = openOrderedHistory(dresses(), identity);
    const s = history.session;
    await s.dispatch(pick());
    const before = standing(s);
    const acts = history.length;
    const gap = door(s)({ op: 'select', target: 'bar', asked: 'agent', by: 'user', approver: 'reviewer-7', reason: 'not this one', agentCall: { toolCallId: 'call-9', runId: 'run-1' } });
    expect(gap).toMatchObject({ code: 'declined', op: 'select', target: 'bar', detail: 'declined by user ("reviewer-7"): "not this one"' });
    expect(s.gaps()).toEqual([gap]);
    expect(standing(s)).toEqual(before);
    expect(history.length).toBe(acts + 1);
    // who asked stays `by`, as on every refusal; who declined and why ride beside it; the label and the call do not
    const row = history.at(acts)!;
    expect(row).toMatchObject({ kind: 'refused', op: 'select', code: 'declined', target: 'bar', by: 'agent', declinedBy: 'user', reason: 'not this one' });
    expect(JSON.stringify(row)).not.toContain('reviewer-7');
    expect(JSON.stringify(row)).not.toContain('call-9');
  });

  it('with no reason, no label, no call and no target, says only who declined', async () => {
    const history = openOrderedHistory(dresses(), identity);
    const gap = door(history.session)({ op: 'analyze', asked: 'agent', by: 'system' });
    expect(gap).toMatchObject({ code: 'declined', op: 'analyze', detail: 'declined by system' });
    expect(gap.target).toBeUndefined();
    const row = history.at(0)!;
    expect(row).toMatchObject({ kind: 'refused', code: 'declined', by: 'agent', declinedBy: 'system' });
    expect(row).not.toHaveProperty('reason');
    expect(JSON.parse((await history.checkpoint()).body)).not.toHaveProperty('declinedCalls');
  });

  it('in a session with no ordered history, files the gap alone', () => {
    const s = dresses();
    const gap = door(s)({ op: 'select', target: 'bar', asked: 'agent', by: 'user', agentCall: { toolCallId: 'call-9' } });
    expect(s.gaps()).toEqual([gap]);
    expect(s.log.records).toHaveLength(0);
  });

  it('an ordinary refusal is recorded as it always was: no key of a decline on its act', async () => {
    const history = openOrderedHistory(dresses(), identity);
    await history.session.dispatch({ verb: 'select', viewId: 'nowhere', field: 'category', value: 'Formal', cause });
    expect(Object.keys(history.at(0)!).sort()).toEqual(['at', 'by', 'code', 'id', 'kind', 'op', 'target']);
  });
});
