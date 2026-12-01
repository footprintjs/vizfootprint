import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { vizAsTools } from 'vizfootprint/agent';
import { openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';

const filter = field => ({ verb: 'filter', viewId: 'scatter', field, range: [60, 120] });
const actors = ['user', 'agent'];

async function exerciseCallers(history) {
  const { session } = history;
  const ports = actors.map(as => vizAsTools(session, { as }));
  const start = history.length;
  for (const port of ports) assert.equal((await port.call('viz.dispatch', filter('price'))).ok, true);
  // Each invocation crosses the column lookup await. Bind attribution independently of completion order.
  const absent = await Promise.all(ports.map((port, i) =>
    port.call('viz.dispatch', filter('absent-' + actors[i]))));
  assert.deepEqual(absent.map(r => r.gap.code), ['needs-column', 'needs-column']);
  for (const port of ports) {
    const refused = await port.call('viz.dispatch', { verb: 'fork', fromCommitId: 'missing-parent' });
    assert.equal(refused.gap.code, 'guard-failed');
  }
  const unbound = await session.dispatch({ ...filter('unbound'), cause: { requestedBy: 'agent', computedBy: 'user' } });
  assert.equal(unbound.rejection.code, 'needs-column');
  const rows = Array.from({ length: history.length - start }, (_, i) => history.at(start + i));
  return rolesOf(rows);
}

function rolesOf(rows) {
  return {
    landed: rows.filter(r => r.kind === 'filter').map(r => r.by),
    columns: Object.fromEntries(rows.filter(r => r.code === 'needs-column').map(r => [r.target, r.by])),
    forks: rows.filter(r => r.op === 'fork').map(r => r.by),
  };
}

function createBookmark(session, name) {
  const result = session.bookmark(name);
  assert.equal(result.ok, true);
  return result.bookmark.id;
}

export async function saveTwins(dashboard, identity) {
  const dash = dashboard(), session = dash.createSession();
  const history = openOrderedHistory(session, identity);
  const initial = await exerciseCallers(history);
  const first = createBookmark(session, 'first');
  assert.equal(session.forgetBookmark('first').ok, true);
  const checkpoint = await history.checkpoint();
  const next = createBookmark(session, 'second');
  const live = await exerciseCallers(history);

  // A dashboard sibling spends an ID that is absent even from this session's ordered acts.
  const sibling = dash.createSession();
  assert.deepEqual(dash.restoreBookmarks([{id:'b41', name:'shared', commitId:session.cursor(),
    by:'user', at:'2026-11-30T00:00:00Z'}]).restored, ['shared']);
  assert.equal(sibling.forgetBookmark('shared').ok, true);
  const sharedCheckpoint = await history.checkpoint();
  const afterShared = createBookmark(session, 'third');
  return { initial, first, checkpoint, next, live, sharedCheckpoint, afterShared };
}

export async function reopenTwins(create, identity, saved) {
  const h = await restoreOrderedHistory(create, identity, saved.checkpoint.body, saved.checkpoint.sha256);
  const start = h.length;
  const historical = Array.from({ length:start }, (_,i) => h.at(i));
  assert.deepEqual(rolesOf(historical), saved.initial);
  assert.deepEqual(historical.slice(-2).map(r => [r.op, r.bookmark]), [['create',saved.first],['forget',saved.first]]);
  const next = createBookmark(h.session, 'second');
  assert.equal(h.length, start + 1);
  const cold = await exerciseCallers(h);
  const raw = JSON.parse(saved.checkpoint.body);
  for (const patch of [{ version:1 }, { bookmarkCounter:-1 }, { bookmarkCounter:0 }]) {
    const body = JSON.stringify({...raw, ...patch});
    const digest = createHash('sha256').update(body).digest('hex');
    await assert.rejects(restoreOrderedHistory(() => assert.fail('invalid counter must precede replay'), identity, body, digest),
      /bookmark allocation counter/);
  }
  const shared = await restoreOrderedHistory(create, identity, saved.sharedCheckpoint.body, saved.sharedCheckpoint.sha256);
  const afterShared = createBookmark(shared.session, 'third');
  const observed = { initial:saved.initial, restored:rolesOf(historical), live:saved.live, cold, first:saved.first,
    liveNext:saved.next, coldNext:next, liveAfterSibling:saved.afterShared, coldAfterSibling:afterShared };
  const expected = { landed:actors, columns:{'absent-user':'user','absent-agent':'agent',unbound:'unknown'}, forks:actors };
  assert.deepEqual(observed, { initial:expected, restored:expected, live:expected, cold:expected, first:'b1',
    liveNext:'b2', coldNext:'b2', liveAfterSibling:'b42', coldAfterSibling:'b42' });
  return observed;
}
