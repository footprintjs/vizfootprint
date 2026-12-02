import { expect, it, vi } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { detachEvent } from '../../../branches/switchEvent.js';
import { allow, fresh, pointer, portFor, read, recover, unavailable } from './public.fixture.mjs';

it.each(['named','seek'])('retains an incomplete %s cut after unwind, including at the current tip', async order => {
  const { session, history } = await fresh();
  const earlier = await history.checkpoint();
  const trusted = pointer(history);
  const enriched = portFor(history);
  const grant = { ...allow(history), overviewPartSizes: true };
  const budgeted = vizAsTools(session, {
    pathEventOrigins: true, overviewMaxBytes: 16000, readPosition: () => grant,
  });
  const boundedRefusal = { ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' };
  const eventCount = session.refs.events().length;
  const rowCount = history.length;
  const failure = new Error('interrupted after first append');
  let partial, nested;
  const failBetweenAppends = () => {
    partial = history.checkpoint().catch(error => error);
    try { session.seek('s1', 'agent'); } catch (error) { nested = error; }
    throw failure;
  };

  const fault = order === 'named'
    ? vi.spyOn(crypto, 'randomUUID').mockImplementationOnce(failBetweenAppends)
    : vi.spyOn(session.refs, detachEvent).mockImplementationOnce(failBetweenAppends);
  // The in-flight reader captured its grant before this half-write.
  const pending = read(enriched);
  const pendingBudgeted = read(budgeted);
  let original;
  try {
    if (order === 'named') session.switchPath('main', 'agent');
    else session.seek('s1', 'user');
  } catch (error) { original = error; }
  finally { fault.mockRestore(); }

  expect(original).toBe(failure);
  expect(nested.message).toMatch(/in progress/);
  expect((await partial).message).toMatch(/incomplete/);
  expect(session.cursor()).toBe('s1');
  expect(session.head).toBe('s1');
  expect(session.refs.events().length - eventCount).toBe(order === 'named' ? 1 : 0);
  expect(history.length - rowCount).toBe(order === 'named' ? 0 : 1);
  if (order === 'seek') expect(history.at(rowCount)).toMatchObject({kind:'seek', by:'user', at:'s1', to:'s1', id:expect.any(String)});
  await expect(history.checkpoint()).rejects.toThrow(/incomplete/);
  expect(await pending).toEqual(unavailable);
  expect(await pendingBudgeted).toEqual(boundedRefusal);
  expect(await read(budgeted)).toEqual(boundedRefusal);
  expect(await read(enriched)).toEqual(unavailable);
  expect(session.switchPath('main', 'agent').ok).toBe(true);
  expect((await read(vizAsTools(session))).ok).toBe(true);
  await expect(history.checkpoint()).rejects.toThrow(/incomplete/);
  const recovered = await recover(earlier, trusted);
  expect(recovered.length).toBe(rowCount);
  expect(recovered.session.refs.events()).toHaveLength(eventCount);
  expect((await read(portFor(recovered))).ok).toBe(true);
});
