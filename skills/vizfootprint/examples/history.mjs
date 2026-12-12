// A stand-alone host with one authorized viewer and a fixed, public fixture.
// Only the two explicit viewer decisions below invoke approval.
import assert from 'node:assert/strict';
import { buildDashboard } from 'vizfootprint/def';
import { dashboardChartTools } from 'vizfootprint/dashboard-charts';
import { vizAsTools } from 'vizfootprint/agent';
import { openOrderedHistory, readNoteCitation, restoreOrderedHistory } from 'vizfootprint/session';
import { createSessionView, sessionSource, timeTravelOf } from 'vizfootprint-ui';
import { createDashboardChartHistory } from 'vizfootprint-studio/dashboard-charts';

const rows = [{ id: 'n', desk: 'North', wait: 8 }, { id: 's', desk: 'South', wait: 3 }];
const definition = {
  meta: { title: 'Service desks' }, data: { desks: { rows, key: 'id' } },
  defaultTable: 'desks', actors: { queues: { actor: 'user' } },
};
const identity = { stream: 'desk-waits', generation: '1', dataRevision: 'fixture-1' };
const create = () => buildDashboard(definition).createSession({ recordNoteCitations: true });
const recipes = [{ id: 'wait', title: 'Wait by desk', goal: 'compare', aggregate: 'mean',
  category: { field: 'desk' }, measure: { field: 'wait', unit: 'min' } }];
const history = openOrderedHistory(create(), identity);
const { session } = history;
const view = createSessionView(sessionSource(session), { as: 'user' });
await view.refresh();
const charts = createDashboardChartHistory(view, recipes);
let epoch = 0;
const stop = view.subscribe(() => { epoch++; });
const revision = () => identity.dataRevision + '/' + epoch;
const port = dashboardChartTools({
  recipes,
  current() {
    const visible = charts.visible();
    if (!visible) return undefined;
    return { revision: revision(), visible, rowsFor: id => id === 'wait' ? rows : undefined };
  },
  commit: change => change.revision === revision() && charts.commit(change),
});

// Give the assistant only the proposal result. In an app the click handler
// keeps approve and decline, and closes over the viewer and grant revision.
const addition = port.prepare('viz.add_chart', { goal: 'compare' });
assert.equal(addition.status, 'ready');
assert.equal(timeTravelOf(view.getState()).explore.at, null);
assert.equal((await addition.approve()).status, 'applied');
assert.deepEqual(charts.visible(), ['wait']);
await view.emit('queues', { rawValue: 'North', encoding: { kind: 'point', field: 'desk' } });
const picked = view.getState().cursor;
const notes = vizAsTools(session, { notes: { model: 'example' } });
const saved = await notes.call('viz.note', {
  text: 'North recorded an eight-minute wait.', refs: [{ span: [0, 5], commit: picked }],
});
assert.equal(saved.ok, true);
await view.refresh();
const note = view.getState().cursor;
const removal = port.prepare('viz.remove_chart', { id: 'wait' });
assert.equal(removal.status, 'ready');
assert.equal((await removal.approve()).status, 'applied');
const removed = view.getState().cursor;
assert.equal(timeTravelOf(view.getState()).explore.at, 4);
const checkpoint = await history.checkpoint();
stop();
view.dispose();

// In production, obtain the digest and identity from a trusted host record.
// Recheck grants for the new viewer before granting access to a single row.
const restored = await restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256);
const reader = restored.session;
const replay = createSessionView(sessionSource(reader), { as: 'user' });
await replay.refresh();
const layout = createDashboardChartHistory(replay, recipes);
const grant = {
  session: reader, revision: identity.dataRevision, reader: 'user',
  allows: (id, field) => id === 'queues' && field === 'desk',
  allowsRows: (id, table, key) => id === 'queues' && table === 'desks' && key === 'id',
};
const hit = await readNoteCitation(reader, note, 0, { as: 'user', currentGrant: () => grant });
assert.equal(hit.ok, true);
assert.deepEqual(hit.rowIds, ['n']);
assert.deepEqual(layout.visibleAt(hit.commitId), ['wait']);
assert.equal(replay.getState().cursor, removed);
assert.deepEqual(layout.visible(), []);
await replay.seek(note);
assert.equal(replay.getState().notes.length, 1);
assert.deepEqual(layout.visible(), ['wait']);
await replay.seek(picked);
assert.equal(replay.getState().notes?.length ?? 0, 0);
await replay.seek(removed);
assert.equal(replay.getState().commits.length, 4);
assert.deepEqual(layout.visible(), []);
replay.dispose();
console.log('PASS — Add, Select, Save note and Remove replayed. North resolved to row n.');
