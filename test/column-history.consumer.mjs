import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export function definition(extra = false) {
  return {
    data: { cases: { key: 'id', rows: [
      { id: 'case-a', category: 'A', ...(extra && { agentAnswer: 'Healthy' }) },
      { id: 'case-b', category: 'B', ...(extra && { agentAnswer: 'Investigate' }) },
    ], columns: { id: { role: 'identifier' }, category: { role: 'dimension' },
      ...(extra && { agentAnswer: { role: 'dimension' } }),
    } } },
    actors: { incidents: { actor: 'user', label: 'Incidents' } },
    encodings: [{ viewId: 'incidents', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
    defaultTable: 'cases',
  };
}

const identity = { stream: 'column-test', generation: 'one', dataRevision: 'old-rows' };
const unavailable = { status: 'unavailable' };
const cells = [{ key: 'case-a', value: 'Healthy' }, { key: 'case-b', value: 'Investigate' }];
export const extension = () => ({ definition: definition(true), column: 'agentAnswer', cells,
  dataRevision: 'new-rows', expectedSource: 'old-pointer' });
const saved = [{
  id: 'p1', name: 'formerly saved',
  conditions: [{ viewId: 'incidents', kind: 'point', field: 'category', value: 'A' }],
  from: ['s41'], by: 'user', at: '2026-11-21T00:00:00Z',
}];
const bookmark = id => [{ id, name: 'bookmark ' + id, commitId: 's1', by: 'user', at: '2026-11-21T00:00:00Z' }];

export function host() {
  const grant = { reader: 'fixture', revision: 'policy', proofIdentity: 'approved-policy', allows: () => true };
  const states = new Map(), receipts = new Map();
  let installed;
  let currentGrant = grant;
  let checkGrant;
  const options = {
    current: () => {
      checkGrant?.();
      return currentGrant;
    },
    store: { holds: { name: 'viz.acts', version: 1 }, transaction(key, effect) {
      return effect({
        read: () => structuredClone(states.get(key)),
        write: state => states.set(key, structuredClone(state)),
        accepted: id => structuredClone(receipts.get(key + id)),
        rememberAcceptance: (id, receipt) => receipts.set(key + id, structuredClone(receipt)),
      });
    } },
  };
  return {
    options, states, revoke: () => { currentGrant = undefined; },
    checkGrant: check => { checkGrant = check; },
    get installed() { return installed; },
    commit: async plan => {
      assert.equal(plan.expectedSource, 'old-pointer');
      for (const [capsule, key] of [[plan.sourceCheckpoint, plan.sourceReader.key],
        [plan.target.checkpoint, plan.target.readerKey]]) {
        const native = JSON.parse(JSON.parse(capsule.body).original.body);
        assert.deepEqual(JSON.parse(key), ['viz.acts', null, native.stream, native.generation, native.lineage,
          native.dashboardRevision, native.dataRevision, 'fixture', 'policy', null]);
      }
      assert.deepEqual(states.get(plan.sourceReader.key), { position: plan.sourceReader.position, anchor: plan.sourceReader.anchor });
      assert.ok(!states.has(plan.target.readerKey));
      states.set(plan.target.readerKey, { position: plan.target.position, anchor: plan.target.anchor });
      installed = plan.target;
      return 'committed';
    },
  };
}

async function deliver(owner) {
  assert.equal(await owner.qualify(), 'ready');
  const id = await owner.issue();
  assert.equal(typeof id, 'string');
  const page = JSON.parse(await owner.page(id));
  assert.equal(page.status, 'ready');
  assert.equal(await owner.accept(id), 'accepted');
  return { id, acts: page.acts };
}

export async function setup(api) {
  const app = host();
  const owner = api.openColumnHistory(definition(), identity, app.options);
  const selected = await owner.select('category', 'A');
  assert.equal(selected.commit.id, 's1');
  selected.commit.cause.requestedBy = 'caller-local-change';
  assert.deepEqual((await owner.restoreSessionBookmarks(bookmark('b7'))).restored, ['bookmark b7']);
  const marked = await owner.bookmark('side act');
  assert.equal(marked.ok, true);
  marked.bookmark.name = 'caller-local-change';
  assert.equal(JSON.parse(JSON.parse((await owner.checkpoint()).body).original.body).bookmarks[1].name, 'side act');
  const first = await deliver(owner);
  assert.deepEqual(first.acts.map(act => act.kind), ['select','bookmark']);
  assert.equal(first.acts[0].by, 'user');
  assert.equal([...app.states.values()][0].position, 2);
  return { app, owner, first };
}

function keyedDefinition(ids, extra = false) {
  const next = definition(extra);
  next.data.cases.rows.forEach((row, index) => { row.id = ids[index]; });
  return next;
}

const admissionCases = {
  async bookmark(api, ordinary) {
    const app = host();
    const owner = api.openColumnHistory(definition(), identity, app.options);
    await owner.select('category', 'A');
    const before = await owner.checkpoint();
    const missing = [{ ...bookmark('b1')[0], commitId: 's41' }];
    for (const entry of ['restoreDashboardBookmarks', 'restoreSessionBookmarks']) {
      assert.equal((await owner[entry](missing)).refused.length, 1, 'reject bookmark for an unowned commit');
      assert.deepEqual(await owner.checkpoint(), before);
    }
    assert.deepEqual((await owner.restoreDashboardBookmarks(bookmark('b1'))).restored, ['bookmark b1']);
    assert.ok(await api.reopenColumnHistory(definition(), identity, app.options, await owner.checkpoint()));
    const dashboard = ordinary.buildDashboard(definition());
    assert.deepEqual(dashboard.restoreBookmarks(missing).restored, ['bookmark b1']);
  },
  async rowIds(api, ordinary) {
    const duplicate = keyedDefinition([1, '1']);
    assert.throws(() => api.openColumnHistory(duplicate, identity, host().options), /proof unavailable/,
      'refuse duplicate native row IDs');
    assert.deepEqual((await ordinary.buildDashboard(duplicate).createSession().viewQuery()).rowIds, ['1', '1']);
    const app = host();
    const distinct = keyedDefinition([1, '2']);
    const owner = api.openColumnHistory(distinct, identity, app.options);
    assert.deepEqual((await owner.rows()).rowIds, ['1', '2']);
    await owner.select('category', 'A');
    await deliver(owner);
    const update = { ...extension(), definition: keyedDefinition([1, '2'], true),
      cells: [{ key: '1', value: 'Healthy' }, { key: 2, value: 'Investigate' }] };
    assert.throws(() => owner.stage({ ...update,
      cells: [{ key: 1, value: 'Healthy' }, { key: '1', value: 'Investigate' }] }), /proof unavailable/);
    const ticket = await owner.stage(update);
    assert.deepEqual(await owner.publish(ticket, app.commit), { status:'published' });
    const target = app.installed;
    const reopened = await api.reopenColumnHistory(update.definition, target.identity, app.options, target.checkpoint);
    const result = await reopened.rows();
    assert.deepEqual(result.rowIds, ['1', '2']);
    assert.deepEqual(result.rows.map(row => row.agentAnswer), ['Healthy', 'Investigate']);
  },
  async allocator(api, ordinary) {
    const maximum = Number.MAX_SAFE_INTEGER;
    const at = id => [{ ...saved[0], from: [id] }];
    const dangerous = at('s' + maximum);
    const ordinaryDashboard = ordinary.buildDashboard(definition());
    assert.deepEqual(ordinaryDashboard.restoreSaved(dangerous).restored, ['formerly saved']);
    for (const entry of ['restoreSaved', 'restoreDashboardSaved']) {
      const app = host();
      const owner = api.openColumnHistory(definition(), identity, app.options);
      const before = await owner.checkpoint();
      for (const value of [dangerous, at('s0' + maximum), at('s' + (maximum + 1)), at(93)]) {
        assert.deepEqual(await owner[entry](value), unavailable, 'refuse unsafe saved reservation before native restore');
        assert.deepEqual(await owner.checkpoint(), before);
      }
      assert.deepEqual((await owner[entry](at('s' + (maximum - 2)))).restored, ['formerly saved']);
      assert.equal((await owner.forgetSaved('formerly saved')).ok, true);
      assert.equal((await owner.select('category', 'A')).commit.id, 's' + (maximum - 1));
      const exhausted = await owner.checkpoint();
      assert.deepEqual(await owner.select('category', 'B'), unavailable, 'refuse allocation beyond the checkpoint floor');
      assert.deepEqual(await owner.checkpoint(), exhausted);
      const reopened = await api.reopenColumnHistory(definition(), identity, app.options, exhausted);
      assert.deepEqual(await reopened.select('category', 'B'), unavailable);
    }
    const app = host();
    const owner = api.openColumnHistory(definition(), identity, app.options);
    await owner.select('category', 'A');
    const before = await owner.checkpoint();
    assert.deepEqual(await owner.restoreDashboardBookmarks(bookmark('b' + maximum)), unavailable);
    assert.deepEqual(await owner.restoreDashboardSaved([{ ...saved[0], id: 'p' + maximum }]), unavailable);
    assert.deepEqual(await owner.checkpoint(), before);
    const batch = [
      { ...bookmark('b2')[0], commitId: 'missing' },
      { ...bookmark('b3')[0], id: undefined, name: 'minted' },
      bookmark('b' + (maximum - 1))[0],
      bookmark('b1')[0],
    ];
    delete batch[1].id;
    assert.deepEqual(await owner.restoreDashboardBookmarks(batch), unavailable,
      'refuse an unsafe mixed batch even when native validation skips a record');
    assert.deepEqual(await owner.checkpoint(), before);
    assert.deepEqual((await owner.restoreDashboardBookmarks(bookmark('b' + (maximum - 2)))).restored,
      ['bookmark b' + (maximum - 2)]);
    assert.equal((await owner.bookmark('last available bookmark')).bookmark.id, 'b' + (maximum - 1));
    const lastBookmark = await owner.checkpoint();
    assert.deepEqual(await owner.bookmark('past the checkpoint bound'), unavailable);
    assert.deepEqual(await owner.checkpoint(), lastBookmark);
    const reopened = await api.reopenColumnHistory(definition(), identity, app.options, lastBookmark);
    assert.deepEqual(await reopened.bookmark('still past the checkpoint bound'), unavailable);
  },
};

export async function runColumnAdmission(api, ordinary, selection) {
  for (const name of selection ? [selection] : Object.keys(admissionCases)) {
    await admissionCases[name](api, ordinary);
    console.log('admission', name, 'passed');
  }
}

async function reserve(owner, entry = 'restoreSaved', id = 's41') {
  const picture = [{ ...saved[0], from: [id] }];
  assert.deepEqual((await owner[entry](picture)).restored, ['formerly saved']);
  assert.equal((await owner.forgetSaved('formerly saved')).ok, true);
}

function pause() {
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  return { ready, release };
}

export async function runColumnHistory({ openColumnHistory, reopenColumnHistory }, ordinary) {
  assert.equal(typeof openColumnHistory, 'function');
  const api = { openColumnHistory, reopenColumnHistory };
  const old = ordinary.buildDashboard(definition()).createSession();
  const oldHistory = ordinary.openOrderedHistory(old, identity);
  await old.dispatch({ verb:'select', viewId:'incidents', field:'category', value:'A',
    cause:{ requestedBy:'user', computedBy:'user' } });
  const v2 = await oldHistory.checkpoint();
  const ordinaryTwin = await ordinary.restoreOrderedHistory(() => ordinary.buildDashboard(definition()).createSession(),
    identity, v2.body, v2.sha256);
  assert.deepEqual(ordinaryTwin.at(0), oldHistory.at(0));
  await assert.rejects(() => ordinary.restoreOrderedHistory(() => ordinary.buildDashboard(definition(true)).createSession(),
    identity, v2.body, v2.sha256), /fresh matching dashboard/);
  await assert.rejects(() => reopenColumnHistory(definition(), identity, host().options, v2), /unavailable/);

  for (const spent of [false,true]) {
    const { owner, app, first } = await setup(api);
    if (spent) await reserve(owner);
    const ticket = await owner.stage(extension());
    assert.deepEqual(await owner.publish(ticket, app.commit), { status:'published' });
    assert.deepEqual(await owner.select('category', 'B'), unavailable, 'old epoch refuses a new selection');
    const target = app.installed;
    assert.equal(target.position, 2);
    const reopened = await reopenColumnHistory(definition(true), target.identity, app.options, target.checkpoint);
    assert.equal((await reopened.rows()).rows[1].agentAnswer, 'Investigate');
    assert.equal(await reopened.accept(first.id), 'unavailable');
    const second = await reopenColumnHistory(definition(true), target.identity, app.options, await reopened.checkpoint());
    const next = await second.select('category', 'B');
    assert.equal(next.commit.id, spent ? 's42' : 's2', 'second reopen preserves native allocator');
    const delivered = await deliver(second);
    assert.deepEqual(delivered.acts.map(act => act.id), [next.commit.id]);
    assert.deepEqual(app.states.get(target.readerKey), { position:3, anchor:JSON.parse(JSON.parse((await second.checkpoint()).body).original.body).entries[2].witness });
    await reserve(second, 'restoreDashboardSaved', 's71');
    const farther = await reopenColumnHistory(definition(true), target.identity, app.options, await second.checkpoint());
    assert.equal(await farther.accept(delivered.id), 'accepted');
    assert.equal((await farther.select('category', 'A')).commit.id, 's72');
  }

  for (const entry of ['restoreDashboardBookmarks','restoreSessionBookmarks']) {
    {
      const { owner, app } = await setup(api);
      const ticket = await owner.stage(extension());
      const before = await owner.checkpoint();
      assert.deepEqual((await owner[entry](bookmark('b2'))).restored, ['bookmark b2']);
      const after = await owner.checkpoint();
      const pre = JSON.parse(JSON.parse(before.body).original.body), post = JSON.parse(JSON.parse(after.body).original.body);
      assert.deepEqual({ ...post, bookmarks:pre.bookmarks }, pre);
      assert.deepEqual(await owner.publish(ticket, app.commit), unavailable, 'restore-first must refuse changed live bookmarks');
      assert.equal(app.installed, undefined);
    }
    {
      const { owner, app } = await setup(api);
      const ticket = await owner.stage(extension());
      const arrived = pause(), release = pause();
      const publishing = owner.publish(ticket, async plan => {
        arrived.release();
        await release.ready;
        return app.commit(plan);
      });
      await arrived.ready;
      const queued = owner[entry](bookmark('b2'));
      release.release();
      assert.deepEqual(await publishing, {status:'published'});
      assert.deepEqual(await queued, unavailable, 'cutover-first must refuse the old native restore');
      const oldSnapshot = JSON.parse(JSON.parse(app.installed.checkpoint.body).original.body);
      assert.deepEqual(oldSnapshot.bookmarks.map(row => row.id), ['b7','b8']);
    }
  }

  for (const entry of ['restoreSaved', 'restoreDashboardSaved']) {
    const { owner, app } = await setup(api);
    const ticket = await owner.stage(extension());
    const before = JSON.parse((await owner.checkpoint()).body);
    await reserve(owner, entry);
    const after = JSON.parse((await owner.checkpoint()).body);
    assert.deepEqual(before.original, after.original);
    assert.equal(after.commitFloor, 41);
    assert.deepEqual(await owner.publish(ticket, app.commit), unavailable, 'allocator-only movement invalidates the cut');
    assert.equal(app.installed, undefined);

    const next = await owner.stage(extension());
    const arrived = pause(), release = pause();
    const publishing = owner.publish(next, async plan => {
      arrived.release();
      await release.ready;
      return app.commit(plan);
    });
    await arrived.ready;
    const staleReservation = owner[entry](saved);
    release.release();
    assert.deepEqual(await publishing, { status:'published' });
    assert.deepEqual(await staleReservation, unavailable, 'cutover-first refuses an old reservation');
    assert.equal(JSON.parse(app.installed.checkpoint.body).commitFloor, 41);
  }

  {
    const { owner, app } = await setup(api);
    const capsule = await owner.checkpoint();
    await assert.rejects(() => reopenColumnHistory(definition(), { ...identity, stream:'other' }, app.options, capsule),
      /checkpoint identity mismatch/);
    for (const override of [{ commitFloor:0 }, { commitFloor:'41' }, { rows:'wrong rows' }]) {
      const body = JSON.stringify({ ...JSON.parse(capsule.body), ...override });
      const sha256 = createHash('sha256').update(body).digest('hex');
      // The fixture plays the trusted host to exercise each validator downstream of the digest check.
      await assert.rejects(() => reopenColumnHistory(definition(), identity, app.options, { body, sha256 }), /unavailable/);
    }
    assert.equal(app.installed, undefined);
  }

  {
    const { owner, app } = await setup(api);
    const changed = extension();
    changed.definition.data.cases.rows[0].category = 'X';
    assert.throws(() => owner.stage(changed), /unavailable/);
    const changedBinding = extension();
    changedBinding.definition.encodings[0].initial.x = 'id';
    assert.throws(() => owner.stage(changedBinding), /unavailable/);
    const crossed = await setup(api);
    const [[key, row]] = [...app.states], other = [...crossed.app.states.values()][0];
    app.states.set(key, { ...row, anchor:other.anchor });
    assert.deepEqual(await owner.stage(extension()), unavailable);
    app.states.set(key, row);
    const ticket = await owner.stage(extension());
    assert.deepEqual(await crossed.owner.publish(ticket, crossed.app.commit), unavailable);
    const committedButLost = await owner.publish(ticket, async plan => {
      await app.commit(plan);
      throw new Error('fixture lost acknowledgement');
    });
    assert.deepEqual(committedButLost, {status:'uncertain'});
    assert.deepEqual(await owner.checkpoint(), unavailable);
    assert.equal(app.installed.position, 2);
  }

  {
    const { owner, app } = await setup(api);
    const ticket = await owner.stage(extension());
    app.revoke();
    assert.deepEqual(await owner.publish(ticket, () => assert.fail('revoked grant entered the host write')), unavailable);
    assert.equal(app.installed, undefined);
  }
  {
    const { owner } = await setup(api);
    await owner.select('category', 'B');
    assert.equal(await owner.qualify(), 'ready');
    const issued = await owner.issue();
    assert.equal(typeof issued, 'string');
    assert.deepEqual(await owner.stage(extension()), unavailable, 'outstanding delivery refuses staging');
    assert.equal(await owner.accept(issued), 'unavailable');
    await owner.page(issued);
    assert.equal(await owner.accept(issued), 'accepted');
    const next = await owner.stage(extension());
    assert.deepEqual(await owner.publish(next, async () => 'refused'), unavailable);
    assert.equal((await owner.rows()).ok, true, 'explicit no-write refusal leaves the owner live');
  }

  console.log(JSON.stringify({ ordinaryStrict:true, selectedSuccessors:2, secondReopen:true,
    restoreOrderings:4, allocatorOnlyStale:2, incompatibleData:true, crossedWitness:true, uncertainCommitFencesOld:true,
    revokedBeforePublish:true, outstandingDeliveryRefused:true, noWriteRefusalKeepsOwner:true,
    malformedOrCrossedCapsules:4, staleReservationsRefused:2 }));
}

// The shipped-package check invokes this file directly after building.
if (process.argv[1]?.endsWith('/column-history.consumer.mjs')) {
  const { buildDashboard } = await import('vizfootprint/def');
  const session = await import('vizfootprint/session');
  await runColumnHistory(session, { ...session, buildDashboard });
  await runColumnAdmission(session, { ...session, buildDashboard });
}
