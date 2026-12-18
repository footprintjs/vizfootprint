// @example Build a temporary dashboard, refresh a panel and reopen a saved finding
import assert from 'node:assert/strict';
import {
  createConversationDashboard, addResult, readPanel, inspectPanel, prepareConversationResult, restoreConversationDashboard,
} from 'vizfootprint/conversation';

const conversation = 'desk-42';
const results = new Map();
const comparison = {
  conversation, resultId: 'counter', revision: 1,
  title: 'Wait by desk', intent: 'compare', fields: ['desk', 'minutes'],
  subject: 'Wait time', statistic: 'Median', grain: 'aggregate',
  scope: 'Departures', window: 'Monday', unit: 'min',
  rows: [{ desk: 'North', minutes: 4 }, { desk: 'South', minutes: 8 }],
};

// A real host must authorize the viewer and the requested snapshot on every read.
const resolve = ref => ref.conversation === conversation && ref.resultId === 'counter'
  ? results.get(ref.revision) : undefined;
let state = createConversationDashboard(conversation);
function deliver(result) {
  const measured = prepareConversationResult(result);
  results.set(result.revision, measured);
  state = addResult(state, measured);
}
deliver(comparison);
const saved = state.panels[0];
assert.equal(addResult(state, comparison), state);
deliver({ ...comparison, revision: 2, rows: [{ desk: 'North', minutes: 6 }, { desk: 'South', minutes: 8 }] });
deliver({ ...comparison, revision: 3, window: 'Tuesday' });
const reopened = restoreConversationDashboard(conversation, JSON.parse(JSON.stringify(state)));
assert.equal(reopened.panels.length, 2);
assert.equal(readPanel(reopened.panels[0], resolve).rows[0].minutes, 6);
const finding = inspectPanel(reopened, saved, resolve);
assert.equal(finding.status, 'historical');
assert.equal(finding.view.rows[0].minutes, 4);
const failed = addResult(reopened, { ...comparison, revision: 5, rows: [] });
assert.equal(inspectPanel(failed, saved, resolve).status, 'newer-unavailable');
assert.equal(addResult(failed, { ...comparison, revision: 4 }), failed);
results.delete(1);
assert.equal(readPanel(saved, resolve), undefined);
console.log('Two panels. The saved finding kept its own revision until access expired.');
