import { createActions, createTrail } from 'foottrailjs';
import { joinActionList } from 'vizfootprint/action-list';
import { session } from './connect.ts';

const print = () => 'printed';

// show
const trail = createTrail();
const list = createActions(trail);

// A button of your own page, and the charts beside it.
list.add('page.print', { does: 'Prints the page.', run: print });
export const charts = joinActionList(session, list);

// An assistant looks first. Then it asks.
const agent = list.agent({ kind: 'agent', run: 'run-1' });
agent.look('viz.dispatch');
export const answer = await agent.ask('viz.dispatch', {
  verb: 'select',
  viewId: 'flown',
  field: 'airport',
  value: 'Phoenix',
});
// end

export { list, trail };
