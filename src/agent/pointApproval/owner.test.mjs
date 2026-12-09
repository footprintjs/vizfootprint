import { afterEach, expect, it, vi } from 'vitest';
import { openPointApproval } from 'vizfootprint/agent';
import { definition } from '../../../test/column-history.consumer.mjs';
import { agentCall, fixture, humanCause, pick, unavailable } from './fixture.mjs';

afterEach(() => vi.useRealTimers());

it('requires owned fixed data and refuses asks on a detached tip', async () => {
  const def = definition();
  def.data.cases.engine = 'server';
  expect(() => openPointApproval(def, { stream: 'test', generation: 'one', dataRevision: 'test' })).toThrow();
  const { session, ask, snapshot } = await fixture();
  expect(session.seek(session.head, 'user').ok).toBe(true);
  const before = snapshot();
  expect(await ask()).toEqual(unavailable);
  expect(snapshot()).toEqual(before);
});

it('exposes one mutation request and refuses alternate writers, forged decisions and clears', async () => {
  const { owner, agentPort, ask, snapshot } = await fixture();
  const before = snapshot();
  expect(agentPort.tools().map(tool => tool.name).sort()).toEqual(['viz.compare', 'viz.dispatch', 'viz.whats_here', 'viz.why']);
  for (const [tool, args] of [
    ['viz.fork', {}], ['viz.bookmark', {}], ['viz.declare_analysis', {}], ['viz.propose_chart', {}],
    ['viz.paths', { action: 'switch', name: 'main' }], ['viz.answer', { decision: 'approve' }],
  ]) expect(await agentPort.call(tool, args, agentCall)).toEqual(unavailable);
  for (const input of [pick(null), pick(Infinity), { ...pick('B'), approval: true }, { ...pick('B'), values: ['B'] },
    { ...pick('B'), verb: 'filter' }, { ...pick('B'), viewId: 'other' }, { ...pick('B'), field: 'missing' }]) {
    expect(await ask(input)).toEqual(unavailable);
  }
  expect(await ask(pick('B'), { toolCallId: 'only-half' })).toEqual(unavailable);
  const { askId } = await ask();
  expect(owner.readAsk(askId).point.value).toBe('B');
  expect(await owner.apply(askId, 'invented')).toEqual(unavailable);
  expect(snapshot()).toEqual(before);
});

it.each(['decline', 'withdraw'])('records %s with no protected selection or branch effect', async outcome => {
  const { owner, session, history, ask, audit, snapshot } = await fixture();
  const before = snapshot();
  const acts = history.length;
  const observed = vi.fn();
  session.log.port.listen(observed);
  const { askId } = await ask();
  expect(owner.answer(askId, 'human-choice', outcome === 'decline' ? 'decline' : 'approve')).toBe(true);
  if (outcome === 'withdraw') expect(owner.withdraw(askId, 'human-choice')).toBe(true);
  expect(await owner.apply(askId, 'human-choice')).toEqual(unavailable);
  const receipt = await audit().read(askId, 'human-choice');
  expect(receipt).toMatchObject({ ok: true, status: outcome === 'decline' ? 'declined' : 'withdrawn' });
  expect(receipt).not.toHaveProperty('commitId');
  expect(observed).not.toHaveBeenCalled();
  if (outcome === 'withdraw') {
    expect(snapshot()).toEqual(before);
    expect(session.gaps()).toEqual([]);
    return;
  }
  // the no is recorded as something not done: one gap and one act of the history, and no commit, cursor or path moves
  const { witness, ...same } = snapshot();
  const { witness: witnessBefore, ...sameBefore } = before;
  expect(same).toEqual(sameBefore);
  expect(witness).not.toBe(witnessBefore);
  expect(session.gaps()).toEqual([expect.objectContaining({ code: 'declined', op: 'select', target: 'incidents', detail: 'declined by user ("approver")' })]);
  expect(history.length).toBe(acts + 1);
  expect(history.at(acts)).toMatchObject({ kind: 'refused', op: 'select', code: 'declined', target: 'incidents', by: 'agent', declinedBy: 'user' });
});

it('records who approved on the commit it lands, under the label the write grant gave', async () => {
  const { owner, session, approved } = await fixture();
  await owner.apply(...await approved());
  expect(session.log.records.at(-1).approval).toEqual({ by: 'user', approver: 'approver' });
  // the commit a person made alone, before, says nothing of an approval
  expect(session.log.records[0]).not.toHaveProperty('approval');
});

it('lands one exact commit, recovers the receipt after a lost reply and cannot spend after undo', async () => {
  const { owner, session, approved, audit, ask } = await fixture();
  const parent = session.head;
  const ids = await approved();
  const ownerRead = audit();
  expect(await ownerRead.read(...ids)).toEqual(unavailable);
  const first = owner.apply(...ids);
  expect(await owner.apply(...ids)).toEqual(unavailable);
  await first; // The original transport result was lost.
  const receipt = await ownerRead.read(...ids);
  expect(receipt).toMatchObject({ status: 'recorded', spent: true, human: 'approver', requestedBy: 'agent', agentCall });
  expect(Reflect.ownKeys(receipt)).not.toContain('delivered');
  expect(session.log.records.at(-1)).toMatchObject({ id: receipt.commitId, parent, viewId: 'incidents', field: 'category', value: 'B', agentCall });
  expect(session.log.records).toHaveLength(2);
  const active = session.paths().find(path => path.active);
  expect(session.refs.tipOf(active.name)).toBe(receipt.commitId);
  expect((await session.overview()).activeSelections).toEqual([expect.objectContaining({
    commitId: receipt.commitId, value: 'B',
  })]);
  expect(await ownerRead.read(...ids)).toEqual(receipt);
  expect((await session.undo(receipt.commitId)).ok).toBe(true);
  expect(await owner.apply(...ids)).toEqual(unavailable);
  const next = await ask();
  expect(owner.answer(next.askId, ids[1], 'approve')).toBe(false);
  expect(await ownerRead.read(next.askId, ids[1])).toEqual(unavailable);
  expect(await ownerRead.read(...ids)).toEqual(receipt);
  expect(session.log.records.filter(record => record.agentCall?.toolCallId === agentCall.toolCallId)).toHaveLength(1);
});

it('rechecks the audit grant after a pending lookup and returns the same exact receipt to a new grant', async () => {
  const { owner, session, approved, audit } = await fixture();
  const ids = await approved();
  await owner.apply(...ids);
  const complete = audit();
  const receipt = await complete.read(...ids);
  const entered = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const previous = audit({ allows: async () => { entered.resolve(); return finish.promise; } });
  const pending = previous.read(...ids);
  await entered.promise;
  owner.setAuditGrant();
  finish.resolve(true);
  expect(await pending).toEqual(unavailable);
  expect(await previous.read(...ids)).toEqual(unavailable);
  expect(await complete.read(...ids)).toEqual(unavailable);
  expect(await audit({ allows: () => false }).read(...ids)).toEqual(unavailable);
  expect(await audit().read('foreign', ids[1])).toEqual(unavailable);
  expect(await audit().read(...ids)).toEqual(receipt);
  expect(session.log.records).toHaveLength(2);
});

it('checks the audit deadline directly while the expiry timer is still pending', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] });
  const { owner, approved, audit } = await fixture();
  const ids = await approved();
  await owner.apply(...ids);
  const deadline = Date.now() + 2;
  const onExpiry = vi.fn(() => owner.setAuditGrant());
  setTimeout(onExpiry, 2);
  const beforeDelivery = audit({ expiresAt: deadline, allows: () => { vi.setSystemTime(deadline); return true; } });
  expect(await beforeDelivery.read(...ids)).toEqual(unavailable);
  expect(onExpiry).not.toHaveBeenCalled();
  expect(await audit().read(...ids)).toMatchObject({ status: 'recorded', spent: true });
});

it('closes both authorities without changing ordinary human dispatch', async () => {
  const { owner, session, ask, audit, approved } = await fixture();
  const ids = await approved();
  const reader = audit();
  owner.close();
  expect(owner.readAsk(ids[0])).toBeUndefined();
  expect(await ask()).toEqual(unavailable);
  expect(await owner.apply(...ids)).toEqual(unavailable);
  expect(await reader.read(...ids)).toEqual(unavailable);
  expect((await session.dispatch({ ...pick('B'), cause: humanCause })).ok).toBe(true);
});
