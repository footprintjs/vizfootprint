// @example Read the effects of a selection from session history.
// Run from a consumer that installed the candidate Viz archive and its FootPrintJS peer.
import assert from 'node:assert/strict';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';

const session = buildDashboard({
  data: { catalog: { rows: [{ category: 'Casual' }, { category: 'Formal' }] } },
  actors: { bar: { actor: 'user', label: 'Category' } },
  encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
  defaultTable: 'catalog',
}).createSession();
const grant = Object.freeze({
  session, revision: 'catalog-v1', reader: 'agent',
  allows: (view, field) => view === 'bar' && field === 'category',
});
const hostOptions = { as: 'agent', selectionHistory: () => grant };
const port = vizAsTools(session, hostOptions);
const history = port.selectionHistory;
const baseline = JSON.parse(history.read({ mode: 'rebaseline' })).baseline;

// The host handles a human selection on the page's own session.
const picked = await session.dispatch({
  verb: 'select', viewId: 'bar', field: 'category', value: 'Casual',
  cause: { requestedBy: 'user', computedBy: 'user' },
});
assert.equal(picked.ok, true);
const body = history.read({ after: baseline }); // forward these UTF-8 bytes as the tool result
const snapshot = JSON.parse(body);
assert.deepEqual(snapshot.entries.map(e => [e.commitId, e.value, e.requestedBy]), [[picked.commit.id, 'Casual', 'user']]);
assert.deepEqual(snapshot.changedByOthers, [picked.commit.id]);
assert.ok(Buffer.byteLength(body) <= 8192);
assert.equal((await port.call(history.name, { after: snapshot.to })).entries.length, 0);

const reopened = vizAsTools(session, hostOptions).selectionHistory;
assert.equal(JSON.parse(reopened.read({ after: baseline })).reason, 'baseline-unavailable');
reopened.dispose();
history.dispose();
assert.equal(JSON.parse(history.read()).rebaselineAvailable, false);
console.log(JSON.stringify({ tool: history.name, value: snapshot.entries[0].value, commitId: picked.commit.id }));
