// @example Put the charts into the one list of actions that a page has for its buttons and its assistant.
import assert from 'node:assert/strict';
import { createActions, createTrail } from 'foottrailjs';
import { joinActionList } from 'vizfootprint/action-list';
import { buildDashboard } from 'vizfootprint/def';

const session = buildDashboard({
  data: { sales: { key: 'id', rows: [{ id: 'a', day: 'Mon', cups: 3 }, { id: 'b', day: 'Tue', cups: 5 }] } },
  defaultTable: 'sales',
  actors: { bars: { actor: 'user', label: 'Cups by day' } },
}).createSession();
const pick = (value) => ({ verb: 'select', viewId: 'bars', field: 'day', value });

// The list of the page, with a button of its own. The page has two rules for an assistant on the charts.
const trail = createTrail();
const list = createActions(trail);
const print = list.add('page.print', { does: 'Prints the page.', run: () => 'printed' });
// 1. A person says yes to all that would leave a commit.
const confirm = ({ input }) => {
  const held = charts.held(input);
  if (!held) return 'This call was not held.'; // nothing passes without a question, and a yes for it is refused
  return held.status === 'ready' && held.approvable === true && `May the assistant do this? ${JSON.stringify(held.act ?? held.shows)}`;
};
// 2. What leaves no commit, such as a way back to an older pick, nobody can be asked about. So only a person does that.
const onlyForward = ({ input }) => {
  const held = charts.held(input);
  return held?.status === 'ready' && held.approvable === false && 'Only a person does this.';
};
const charts = joinActionList(session, {
  ...list,
  add: (name, action) => list.add(name, action.looks ? action : { ...action, confirm, check: (question) => action.check(question) || onlyForward(question) }),
});

// A person presses the button, and clicks on a chart, as always. The trail hears of both.
print.press();
await session.dispatch({ ...pick('Tue'), cause: { requestedBy: 'user', computedBy: 'user', intent: 'a click' } });

// The assistant has one list too. What it asks for on a chart, Viz judges as before, and a no of Viz is its answer.
const agent = charts.holding(list.agent({ kind: 'agent', run: 'run-1' }), 'run-1');
const turn = (input, yes) => {
  agent.look('viz.dispatch'); // it reads what the act takes, and what has happened
  return agent.turn([{ ask: 'viz.dispatch', input }], () => yes);
};
const [no] = await turn({ ...pick('Tue'), field: 'dya' });
assert.equal(no.say.ok, false);

// Without a yes nothing happens. With one, what was shown is what happens, and the commit says who allowed it.
const [waits] = await turn(pick('Mon'));
assert.equal(waits.refused, 'needs a yes');
await turn(pick('Mon'), { kind: 'user' });
const { value, approval } = session.commits('anywhere').at(-1);
assert.deepEqual([value, approval], ['Mon', { by: 'user' }]);

// Nor does it get back to Tuesday by going back in time.
agent.look('viz.fork');
const [back] = await agent.turn([{ ask: 'viz.fork', input: { fromCommitId: session.commits('anywhere')[0].id } }]);
assert.deepEqual(back.why, ['Only a person does this.']);

// One trail has it all. It holds names and no values.
const picked = { verb: 'select', viewId: 'bars' };
assert.deepEqual(trail.steps().filter(({ action, ended }) => action !== 'joined' && ended === 'done').map(({ by, action, input }) => [by.kind, action, input]), [
  ['user', 'page.print', undefined],
  ['user', 'viz.dispatch', picked],
  ['agent', 'viz.dispatch', picked],
]);

// The charts leave the list again. The dashboard goes on without it.
charts.leave();
assert.deepEqual(list.offers('agent').map(({ action }) => action), ['page.print']);
