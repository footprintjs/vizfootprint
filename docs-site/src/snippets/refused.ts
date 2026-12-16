import { vizAsTools } from 'vizfootprint';
import { session } from './connect.ts';

const agent = vizAsTools(session, { as: 'agent' });

// show
export const answer = await agent.call('viz.dispatch', {
  verb: 'select',
  viewId: 'flow', // there is no such chart
  field: 'airport',
  value: 'Phoenix',
});

// answer.ok           false
// answer.gap.detail   'no declared view "flow"'
// answer.gap.nearest  [{ viewId: 'flown', label: 'Number of flights' }]
// end
