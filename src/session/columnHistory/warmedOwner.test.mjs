import { expect, it } from 'vitest';
import { openJoinHistory, reopenJoinWithOmission } from './join.js';
import { apply, extension, identity, offer, source, unavailable } from './joinCase.fixture.mjs';
import { host, trialInbox } from './joinHost.fixture.mjs';

it('refuses an older native handle after the active checkpoint advances for the same transition', async () => {
  let app = host();
  const original = openJoinHistory(source(), identity, app.options);
  expect((await original.select('category', 'A')).ok).toBe(true);
  expect((await original.seek('s1')).ok).toBe(true);
  expect((await original.bookmark('join')).ok).toBe(true);
  await apply(app, original, await offer(original));
  expect(app.position().position).toBe(3);
  const ticket = await original.stageOmission(extension(), trialInbox);
  expect(await original.publish(ticket, app.commit)).toEqual({ status: 'published' });
  app = app.cold();

  const opening = target => reopenJoinWithOmission(extension().definition, target.target().identity, target.options,
    target.snapshot().checkpoint, target.markerReceiver());
  const held = await opening(app);
  const writer = await opening(app);
  const from = app.snapshot();
  expect((await writer.analyze()).ok).toBe(true);
  await app.save(writer);
  const before = app.snapshot();
  expect(before.holder).toBe(from.holder);
  expect(before.transition).toEqual(from.transition);
  expect(before.checkpoint.sha256).not.toBe(from.checkpoint.sha256);

  expect(await held.qualify()).toBe('unavailable');
  expect(await held.issue()).toBeUndefined();
  expect(await held.analyze()).toEqual(unavailable);
  expect(await held.checkpoint()).toEqual(unavailable);
  expect(app.snapshot()).toEqual(before);

  const fresh = await opening(app);
  const id = await offer(fresh);
  const body = await fresh.page(id);
  expect(JSON.parse(body).acts.map(act => act.id)).toEqual(['s2']);
  app.apply(id, body, app.markerReceiver().consumer.receiver);
  const pending = app.snapshot();

  expect(JSON.parse(await held.page(id))).toEqual(unavailable);
  expect(await held.accept(id)).toBe('unavailable');
  expect(app.snapshot()).toEqual(pending);

  expect(await fresh.accept(id)).toBe('accepted');
  expect(app.position().position).toBe(4);
  expect(app.applied()).toEqual([...before.applied, 's2']);
});
