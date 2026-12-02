import { afterEach, expect, it, vi } from 'vitest';
import { agentCall, fixture, humanCause, pick, unavailable } from './fixture.mjs';

afterEach(() => vi.useRealTimers());

it('rejects at the deadline after native preparation while the expiry callback is queued', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] });
  const { owner, session, approved, audit, snapshot } = await fixture();
  const deadline = Date.now() + 3;
  owner.setWriteGrant({ human: 'approver', expiresAt: deadline });
  const expire = vi.fn(() => owner.setWriteGrant());
  setTimeout(expire, 3);
  const ids = await approved();
  const before = snapshot();
  const observer = vi.fn();
  session.log.port.listen(observer);
  const stamp = session.log.stampData;
  vi.spyOn(session.log, 'stampData').mockImplementationOnce(() => { vi.setSystemTime(deadline); return stamp(); });
  expect(await owner.apply(...ids)).toEqual(unavailable);
  expect(expire).not.toHaveBeenCalled();
  expect(observer).not.toHaveBeenCalled();
  expect(snapshot()).toEqual(before);
  expect(await audit().read(...ids)).toMatchObject({ status: 'retired' });
  owner.setWriteGrant({ human: 'approver', expiresAt: Date.now() + 3 });
  expect((await owner.apply(...await approved('fresh'))).ok).toBe(true);
});

it('invalidates a bounded ask while its longer-lived host grant is still current', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'performance'] });
  const { owner, session, approved, snapshot } = await fixture();
  owner.setWriteGrant({ human: 'approver', expiresAt: Date.now() + 120_000 });
  const ids = await approved();
  const before = snapshot();
  const deadline = owner.readAsk(ids[0]).expiresAt;
  const stamp = session.log.stampData;
  vi.spyOn(session.log, 'stampData').mockImplementationOnce(() => { vi.setSystemTime(deadline); return stamp(); });
  expect(await owner.apply(...ids)).toEqual(unavailable);
  expect(snapshot()).toEqual(before);
});

it.each(['revoke', 'same-ID replacement', 'move away and return'])('rejects after the final policy callback can %s', async event => {
  const { owner, session, approved, audit } = await fixture();
  const first = session.head;
  expect((await session.dispatch({ ...pick('B'), cause: humanCause })).ok).toBe(true);
  const end = session.head;
  const active = session.paths().find(path => path.active).name;
  const grant = { human: 'same', expiresAt: Date.now() + 10_000 };
  owner.setWriteGrant({ ...grant, allows: () => {
    if (event === 'same-ID replacement') owner.setWriteGrant(grant);
    else if (event === 'revoke') owner.setWriteGrant();
    else {
      expect(session.seek(first, 'user').ok).toBe(true);
      expect(session.switchPath(active, 'user').ok).toBe(true);
      expect(session.cursor()).toBe(end);
    }
    return true;
  } });
  const ids = await approved();
  const observer = vi.fn();
  session.log.port.listen(observer);
  expect(await owner.apply(...ids)).toEqual(unavailable);
  expect(session.log.records).toHaveLength(2);
  expect(observer).not.toHaveBeenCalled();
  expect(await audit().read(...ids)).toMatchObject({ status: 'retired' });
  owner.setWriteGrant(grant);
  expect((await owner.apply(...await approved('fresh'))).ok).toBe(true);
});

it('refuses reentry of the same approval during native clause preparation', async () => {
  const { owner, session, approved } = await fixture();
  const ids = await approved();
  const stamp = session.log.stampData;
  let repeat;
  vi.spyOn(session.log, 'stampData').mockImplementationOnce(() => {
    repeat = owner.apply(...ids);
    return stamp();
  });
  expect((await owner.apply(...ids)).ok).toBe(true);
  expect(await repeat).toEqual(unavailable);
  expect(session.log.records).toHaveLength(2);
});

it('preserves a pre-append error and allocates a fresh approval after zero acts', async () => {
  const { owner, session, approved, audit, snapshot } = await fixture();
  const before = snapshot();
  const ids = await approved();
  const error = new Error('native stamp failed');
  vi.spyOn(session.log, 'stampData').mockImplementationOnce(() => { throw error; });
  await expect(owner.apply(...ids)).rejects.toBe(error);
  expect(snapshot()).toEqual(before);
  expect(await audit().read(...ids)).not.toHaveProperty('commitId');
  expect(await owner.apply(...ids)).toEqual(unavailable);
  const fresh = await owner.apply(...await approved('fresh'));
  expect(fresh).toMatchObject({ ok: true, commit: { id: 's3' } });
});

it.each(['ref', 'fold'])('retains the exact append and spend when original %s settlement throws', async phase => {
  const { owner, session, history, approved, audit } = await fixture();
  const ids = await approved();
  const start = session.head;
  const active = session.paths().find(path => path.active).name;
  const error = new Error(phase + ' settlement failed');
  if (phase === 'ref') vi.spyOn(session.refs, 'noteCommit').mockImplementationOnce(() => { throw error; });
  else vi.spyOn(session.activeFilters, 'set').mockImplementationOnce(() => { throw error; });
  await expect(owner.apply(...ids)).rejects.toBe(error);
  const recorded = session.log.records.at(-1);
  const receipt = await audit().read(...ids);
  expect(receipt).toMatchObject({ status: 'recorded', spent: true, commitId: recorded.id, agentCall });
  expect(receipt).not.toHaveProperty('folded');
  expect(receipt).not.toHaveProperty('routed');
  expect(receipt).not.toHaveProperty('delivered');
  expect(session.head).toBe(recorded.id);
  expect(session.refs.tipOf(active)).toBe(phase === 'ref' ? start : recorded.id);
  expect(history.length).toBeGreaterThan(1);
  expect(await owner.apply(...ids)).toEqual(unavailable);
  expect(session.log.records).toHaveLength(2);
});

it.each(['ordinary failure report', 'throwing failure reporter'])('preserves original receipt across a reentrant observer and %s', async mode => {
  const { owner, session, approved, audit } = await fixture();
  const ids = await approved();
  const read = audit();
  const effect = new Error('selection observer failed');
  const report = new Error('failure reporter failed');
  if (mode === 'throwing failure reporter') session.log.onSelectionUpdateFailed = () => { throw report; };
  let newer, received;
  session.log.port.listen(() => {
    if (newer) return;
    received = read.read(...ids);
    newer = session.dispatch({ ...pick('A'), cause: humanCause });
    throw effect;
  });
  const applied = owner.apply(...ids);
  if (mode === 'throwing failure reporter') await expect(applied).rejects.toBe(report);
  else expect(await applied).toMatchObject({ ok: true, commit: { id: 's2' } });
  expect(await newer).toMatchObject({ ok: true, commit: { id: 's3', parent: 's2' } });
  const receipt = await read.read(...ids);
  expect(await received).toEqual(receipt);
  expect(receipt).toMatchObject({ status: 'recorded', spent: true, commitId: 's2', agentCall });
  expect(session.log.records.at(-1).agentCall).toBeUndefined();
  expect(session.log.records).toHaveLength(3);
});

it('keeps the approved invocation inside the native writer when public dispatch and commit are wrapped', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'performance'] });
  const { owner, session, approved, snapshot } = await fixture();
  const deadline = Date.now() + 1000;
  owner.setWriteGrant({ human: 'approver', expiresAt: deadline });
  const ids = await approved();
  const before = snapshot();
  const ordinary = session.dispatch.bind(session);
  const wrapper = vi.spyOn(session, 'dispatch').mockImplementation((action, opts) =>
    ordinary({ ...action, cause: { ...action.cause } }, opts));
  const commit = session.log.commit.bind(session.log);
  const commitWrapper = vi.spyOn(session.log, 'commit').mockImplementation((input, opts) =>
    commit({ ...input }, opts));
  const stamp = session.log.stampData;
  vi.spyOn(session.log, 'stampData').mockImplementationOnce(() => { vi.setSystemTime(deadline); return stamp(); });
  expect(await owner.apply(...ids)).toEqual(unavailable);
  expect(wrapper).not.toHaveBeenCalled();
  expect(commitWrapper).not.toHaveBeenCalled();
  expect(snapshot()).toEqual(before);
  expect((await session.dispatch({ ...pick('B'), cause: humanCause })).ok).toBe(true);
  expect(wrapper).toHaveBeenCalledOnce();
  expect(commitWrapper).toHaveBeenCalledOnce();
});

it('continues counting elapsed time after a backwards wall-clock adjustment', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'performance'] });
  const { owner, session, approved, snapshot } = await fixture();
  const epoch = Date.now();
  owner.setWriteGrant({ human: 'approver', expiresAt: epoch + 500 });
  const ids = await approved();
  const before = snapshot();
  const stamp = session.log.stampData;
  vi.spyOn(session.log, 'stampData').mockImplementationOnce(() => {
    const elapsed = performance.now() + 500;
    vi.setSystemTime(epoch - 1_000);
    vi.spyOn(performance, 'now').mockReturnValue(elapsed);
    return stamp();
  });
  expect(await owner.apply(...ids)).toEqual(unavailable);
  expect(snapshot()).toEqual(before);
  vi.restoreAllMocks();
});
