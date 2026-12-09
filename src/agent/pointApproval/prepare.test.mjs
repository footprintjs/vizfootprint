/**
 * The approval port prepares as every port does: `prepare` makes no ask, the
 * land makes it, and `call` is the two in a row. A dispatch here asks a person,
 * so landing hands the session no act and the prepared call carries no `act`.
 */
import { expect, it } from 'vitest';
import { agentCall, fixture, pick, unavailable } from './fixture.mjs';

const land = prepared => (prepared.status === 'ready' ? prepared.land() : prepared.result);

it('a prepared dispatch makes no ask; its land does, and a call asks at once', async () => {
  const { owner, agentPort, snapshot } = await fixture();
  const { asOf } = await agentPort.call('viz.whats_here');
  const before = snapshot();
  const prepared = await agentPort.prepare('viz.dispatch', { ...pick('B'), asOf }, agentCall);
  expect(prepared).toMatchObject({ status: 'ready', tool: 'dispatch' });
  expect('act' in prepared).toBe(false);
  expect(snapshot()).toEqual(before);
  // no ask is pending, so a call asks now
  const asked = await agentPort.call('viz.dispatch', { ...pick('B'), asOf }, agentCall);
  expect(asked.status).toBe('awaiting-approval');
  expect(owner.readAsk(asked.askId)).toBeDefined();
  // the prepared one lands while that ask is live, so it is unavailable, as a second call is
  expect(await land(prepared)).toEqual(unavailable);
  expect(prepared.land()).toBe(prepared.land());
});

it('a read is prepared through the ordinary port; a name the port does not serve is refused at prepare', async () => {
  const { agentPort } = await fixture();
  expect(await agentPort.prepare('viz.whats_here')).toMatchObject({ status: 'ready', tool: 'whats_here' });
  expect(await agentPort.prepare('viz.bookmark', { label: 'x' }, agentCall)).toEqual({ status: 'refused', result: unavailable });
});

it('closed between the prepare and the land: neither a read nor an ask lands, and a new prepare is refused', async () => {
  const { owner, agentPort, snapshot } = await fixture();
  const { asOf } = await agentPort.call('viz.whats_here');
  const read = await agentPort.prepare('viz.whats_here');
  const ask = await agentPort.prepare('viz.dispatch', { ...pick('B'), asOf }, agentCall);
  owner.close();
  const before = snapshot();
  expect(await land(read)).toEqual(unavailable);
  expect(await land(ask)).toEqual(unavailable);
  expect(snapshot()).toEqual(before);
  expect(await agentPort.prepare('viz.whats_here')).toEqual({ status: 'refused', result: unavailable });
});
