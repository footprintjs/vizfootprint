import { expect, it, vi } from 'vitest';
import { dispatchApprovedPoint } from '../../session/pointApproval/native.js';
import { nativeEntries } from '../../session/orderedHistory/nativeEntries.js';
import { CauseSelectionSession } from '../../log/log.js';
import { commitForPublication, guardNativeAppend, NativeAppendRefused } from '../../log/appendGuard.js';
import { fixture, agentCall, humanCause, pick, unavailable } from './fixture.mjs';

it('validates unsupported request shapes and refuses a second live ask', async () => {
  const { owner, agentPort, ask, snapshot } = await fixture();
  const before = snapshot();
  const { asOf } = await agentPort.call('viz.whats_here');
  for (const raw of [undefined, null, [], { ...pick(-0), asOf }, { ...pick('B'), asOf: 'stale' }]) {
    expect(await agentPort.call('viz.dispatch', raw, agentCall)).toEqual(unavailable);
  }
  const live = await ask(pick(true));
  expect(owner.readAsk(live.askId).point.value).toBe(true);
  expect(await ask(pick(0))).toEqual(unavailable);
  expect(owner.withdraw('wrong', 'decision')).toBe(false);
  expect(owner.withdraw(live.askId, 'decision')).toBe(false);
  expect(snapshot()).toEqual(before);
});

it.each(['read', 'answer', 'apply', 'new request'])('withholds a moved ask through %s at its own entry', async entry => {
  const { owner, session, ask } = await fixture();
  const { askId } = await ask();
  if (entry === 'apply') expect(owner.answer(askId, 'eligible-before-move', 'approve')).toBe(true);
  expect((await session.dispatch({ ...pick('A'), cause: humanCause })).ok).toBe(true);
  if (entry === 'read') expect(owner.readAsk(askId)).toBeUndefined();
  if (entry === 'answer') expect(owner.answer(askId, 'too-late', 'approve')).toBe(false);
  if (entry === 'apply') expect(await owner.apply(askId, 'eligible-before-move')).toEqual(unavailable);
  if (entry === 'new request') {
    const next = await ask();
    expect(next.status).toBe('awaiting-approval');
    expect(next.askId).not.toBe(askId);
  }
  expect(session.log.records).toHaveLength(2);
});

it('withholds when write policy denies or audit authority cannot be read', async () => {
  const { owner, session, approved, audit } = await fixture();
  owner.setWriteGrant({ human: 'reviewer', expiresAt: Date.now() + 10_000, allows: () => false });
  const ids = await approved();
  expect(await owner.apply(...ids)).toEqual(unavailable);
  const unavailablePolicy = audit({ allows: () => { throw Error('cannot verify receipt access'); } });
  expect(await unavailablePolicy.read(...ids)).toEqual(unavailable);
  expect(await audit().read(...ids)).toMatchObject({ status: 'retired' });
  expect(session.log.records).toHaveLength(1);
});

it('refuses a guarded append with an unregistered writer, before calling any public door', () => {
  const commit = vi.fn();
  const input = guardNativeAppend({}, { prepare: vi.fn(), current: vi.fn(), appended: vi.fn() });
  expect(() => commitForPublication({ commit }, input)).toThrow(NativeAppendRefused);
  expect(commit).not.toHaveBeenCalled();
});

it('refuses protected dispatch to an unregistered session', async () => {
  const dispatch = vi.fn();
  await expect(dispatchApprovedPoint({ dispatch }, pick('B'), agentCall, {})).rejects.toThrow('native point session is unavailable');
  expect(dispatch).not.toHaveBeenCalled();
});

it('withholds an ask if the occupied native tail has no witness', async () => {
  const { owner, history, ask, snapshot } = await fixture();
  const entries = nativeEntries.get(history);
  const tail = entries.at(-1);
  entries[entries.length - 1] = { ...tail, witness: undefined };
  expect(history.complete).toBe(true);
  const before = snapshot();
  expect(await ask()).toEqual(unavailable);
  expect(snapshot()).toEqual(before);
  entries[entries.length - 1] = tail;
  expect(owner.readAsk((await ask()).askId).point.value).toBe('B');
});

it('refuses if clause preparation let another writer claim the reserved native id', () => {
  const log = new CauseSelectionSession();
  const input = { id: 'same', parent: null, viewId: 'incidents', actorMeta: { actor: 'user' },
    kind: 'point', field: 'category', value: 'B', cause: humanCause };
  const appended = vi.fn();
  guardNativeAppend(input, {
    prepare() {
      log.commit({ ...input, value: 'A' });
      return true;
    },
    current: () => true,
    appended,
  });
  expect(() => commitForPublication(log, input)).toThrow(NativeAppendRefused);
  expect(appended).not.toHaveBeenCalled();
  expect(log.records.map(record => [record.id, record.value])).toEqual([['same', 'A']]);
});
