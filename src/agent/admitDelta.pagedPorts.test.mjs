/**
 * Cases d and l' of the table in `admitDelta.test.ts`, on a paging port (`pathEventPaging`): every overview
 * it serves is partial, and the acts page it serves for `of: ['acts']` is a reply with no `ok`.
 */
import { expect, it } from 'vitest';
import { vizAsTools, applySurfaceDelta } from 'vizfootprint/agent';
import { fixture } from './pathEventPaging/public.coverage.helpers.mjs';

const strict = { budgetedOverview: true };
const READ_AS_IT_IS = 'The reply carries `overviewCoverage`: "partial". A reply with that value is read as it is: ' +
  'neither form of this door makes a whole answer from it. Nothing was applied.';
const NOT_AN_ANSWER = 'The reply is not an answer: its `ok` is not `true` (a port’s refusal carries `ok: false`). Nothing was applied. Keep the answer you hold.';

it('l’ · a paging port serves nothing but partial replies: each is read as it is, and neither form rebuilds from it', async () => {
  const { port, select } = await fixture(3);
  const first = await port.call('viz.whats_here');
  await select('B');
  const replies = [first, await port.call('viz.whats_here'), await port.call('viz.whats_here', { of: ['paths'] }),
    await port.call('viz.whats_here', { since: first.asOf })];
  for (const reply of replies) {
    expect(reply).toMatchObject({ ok: true, overviewCoverage: 'partial' });
    expect(applySurfaceDelta(first, reply)).toEqual({ ok: false, detail: READ_AS_IT_IS });
    for (const held of [first, reply, undefined]) expect(applySurfaceDelta(held, reply, strict).ok).toBe(false);
  }
});

it('d · the acts page and its refusal carry no `ok`: neither is an answer, and the held answer is kept', async () => {
  const { session, port, ordered } = await fixture(3);
  const ordinary = vizAsTools(session);
  const held = await ordinary.call('viz.whats_here');
  ordered.acts.qualify();
  expect(ordered.acts.qualify()).toBe('ready');
  const page = await port.call('viz.whats_here', { of: ['acts'] }, { toolCallId: 'call', historyDeliveryId: ordered.acts.issue() });
  expect(Object.keys(page)).toEqual(['status', 'delivery', 'boundary', 'acts']);
  const unavailable = await port.call('viz.whats_here', { of: ['acts'] }, { toolCallId: 'call', historyDeliveryId: 'short' });
  expect(unavailable).toEqual({ status: 'unavailable' });
  for (const reply of [page, unavailable]) expect(applySurfaceDelta(held, reply)).toEqual({ ok: false, detail: NOT_AN_ANSWER });
  // the advice, followed: the held answer still takes the delta asked from it
  await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'B', cause: { requestedBy: 'user', computedBy: 'user' } }, { as: 'user' });
  const delta = await ordinary.call('viz.whats_here', { since: held.asOf });
  expect(delta.since).toEqual({ requested: held.asOf, served: 'delta', madeFrom: expect.stringMatching(/^a-[1-9][0-9]*-[0-9a-f]{8}$/) });
  expect(JSON.stringify(applySurfaceDelta(held, delta))).toBe(JSON.stringify({ ok: true, answer: await ordinary.call('viz.whats_here') }));
});
