import { expect, it } from 'vitest';
import { sameRestoredSource } from './checkpoint.js';
import { openJoinHistory, reopenJoinWithOmission } from './join.js';
import { apply, extension, identity, offer, source, unavailable } from './joinCase.fixture.mjs';
import { host, trialInbox } from './joinHost.fixture.mjs';

it.each(['missing', 'unreadable'])('preserves an existing delivery when checkpoint selection is %s', async mode => {
  let app = host();
  const original = openJoinHistory(source(), identity, app.options);
  expect((await original.select('category', 'A')).ok).toBe(true);
  expect((await original.seek('s1')).ok).toBe(true);
  expect((await original.bookmark('join')).ok).toBe(true);
  await apply(app, original, await offer(original));
  const ticket = await original.stageOmission(extension(), trialInbox);
  expect(await original.publish(ticket, app.commit)).toEqual({ status: 'published' });
  app = app.cold();

  const definition = extension().definition;
  const target = app.target().identity;
  const options = app.options;
  const receiver = app.markerReceiver();
  const writer = await reopenJoinWithOmission(definition, target, options, app.snapshot().checkpoint, receiver);
  expect((await writer.analyze()).ok).toBe(true);
  await app.save(writer);

  let available = true;
  const lookups = [];
  const current = await reopenJoinWithOmission(definition, target, options, app.snapshot().checkpoint, {
    ...receiver,
    currentCheckpoint(transition, endpoint) {
      lookups.push([transition, endpoint]);
      if (!available && mode === 'unreadable') throw Error('selection unreadable');
      return available ? receiver.currentCheckpoint(transition, endpoint) : undefined;
    },
  });
  const id = await offer(current);
  const body = await current.page(id);
  expect(JSON.parse(body).acts.map(act => act.id)).toEqual(['s2']);
  app.apply(id, body, receiver.consumer.receiver);
  const before = app.snapshot();

  available = false;
  expect(await current.qualify()).toBe('unavailable');
  expect(await current.issue()).toBeUndefined();
  expect(JSON.parse(await current.page(id))).toEqual(unavailable);
  expect(await current.accept(id)).toBe('unavailable');
  expect(await current.rows('incidents')).toEqual(unavailable);
  expect(await current.analyze()).toEqual(unavailable);
  expect(await current.checkpoint()).toEqual(unavailable);
  expect(app.snapshot()).toEqual(before);
  expect(lookups.length).toBeGreaterThan(2);
  for (const [transition, endpoint] of lookups) {
    expect(transition).toBe(receiver.custody.transition.transitionId);
    expect(endpoint).toBe(receiver.consumer.receiver);
  }

  available = true;
  expect(await current.issue()).toBe(id);
  expect(await current.page(id)).toBe(body);
  expect(await current.accept(id)).toBe('accepted');
  expect(app.position().position).toBe(4);
  expect(app.applied()).toEqual([...before.applied]);
});

it('recognizes an exactly identical durable source checkpoint', async () => {
  const app=host();
  const original=openJoinHistory(source(),identity,app.options);
  const checkpoint=await original.checkpoint();
  expect(sameRestoredSource(checkpoint,structuredClone(checkpoint))).toBe(true);
});
