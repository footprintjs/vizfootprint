import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import * as session from 'vizfootprint/session';
import { definition, extension, host, runColumnAdmission, runColumnHistory, setup } from './column-history.consumer.mjs';

const ordinary = { ...session, buildDashboard };

it('preserves the accepted prefix and allocator through additive migration', () =>
  runColumnHistory(session, ordinary));

for (const group of ['bookmark', 'rowIds', 'allocator']) {
  it('checks the additive migration admission for ' + group, () =>
    runColumnAdmission(session, ordinary, group));
}

const unavailable = { status: 'unavailable' };
const scope = { stream:'plain-fixture', generation:'one', dataRevision:'old-rows' };
const picture = { id:'p1', name:'picture', at:'2026-12-01T00:00:00Z', by:'user',
  conditions:[{ viewId:'incidents', kind:'point', field:'category', value:'A' }] };

it('accepts plain null-prototype definitions and rejects malformed restore records', async () => {
  const def = Object.assign(Object.create(null), definition());
  def.data.cases.engine = 'memory';
  const owner = session.openColumnHistory(def, scope, host().options);
  const baseline = await owner.checkpoint();
  expect(await owner.restoreSaved([null])).toEqual(unavailable);
  expect(await owner.restoreDashboardBookmarks([{ id:17 }])).toEqual(unavailable);
  expect(await owner.checkpoint()).toEqual(baseline);
  expect((await owner.restoreSaved([picture])).restored).toEqual(['picture']);
  await expect(owner.checkpoint()).rejects.toThrow('proof unavailable');
  expect((await owner.forgetSaved('picture')).ok).toBe(true);
  expect(await owner.checkpoint()).toEqual(baseline);
});

it('withholds when the grant callback throws or the grant changes before capture', async () => {
  const { app, owner } = await setup(session);
  app.checkGrant(() => { throw Error('authority unavailable'); });
  expect(await owner.rows()).toEqual(unavailable);
  let checks = 0;
  app.checkGrant(() => { if (++checks === 2) app.revoke(); });
  expect(await owner.stage(extension())).toEqual(unavailable);
  expect(checks).toBe(2);
});

it('withholds a captured checkpoint after authority is revoked during native capture', async () => {
  const { app, owner } = await setup(session);
  const captured = owner.checkpoint();
  await Promise.resolve();
  app.revoke();
  expect(await captured).toEqual(unavailable);
});

it('refuses a cut if the accepted reader changes or cannot be read during capture', async () => {
  const { app, owner } = await setup(session);
  const transaction = app.options.store.transaction;
  const [key, state] = [...app.states][0];
  app.options.store.transaction = (key, apply) => {
    const reply = transaction(key, apply);
    queueMicrotask(() => app.states.set(key, { ...state, anchor:'crossed' }));
    return reply;
  };
  expect(await owner.stage(extension())).toEqual(unavailable);
  expect(app.states.get(key).anchor).toBe('crossed');
  app.options.store.transaction = () => { throw Error('private reader store offline'); };
  expect(await owner.stage(extension())).toEqual(unavailable);
});

it('refuses a staged successor when the grant is revoked after a valid source cut', async () => {
  const { app, owner } = await setup(session);
  const transaction = app.options.store.transaction;
  let reads = 0;
  app.options.store.transaction = (key, apply) => {
    const reply = transaction(key, apply);
    if (++reads === 2) queueMicrotask(app.revoke);
    return reply;
  };
  expect(await owner.stage(extension())).toEqual(unavailable);
  expect(reads).toBe(2);
  expect(await owner.rows()).toEqual(unavailable);
});

it('fences the old owner if the host gives no definite publication acknowledgement', async () => {
  const { app, owner } = await setup(session);
  const ticket = await owner.stage(extension());
  expect(await owner.publish(ticket, async plan => { await app.commit(plan); })).toEqual({ status:'uncertain' });
  expect(app.installed.position).toBe(2);
  expect(await owner.rows()).toEqual(unavailable);
});
