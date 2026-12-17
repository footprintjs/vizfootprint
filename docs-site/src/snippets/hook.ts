import { vizAsTools } from 'vizfootprint';
import { createPointer, onScreen } from 'vizfootprint/ui/pointer';
import { session } from './connect.ts';
import { views } from './rows.ts';

// show
const agent = vizAsTools(session, { as: 'agent' });
const pointer = createPointer();
const tools = onScreen(agent, { pointer, views });

export const step = await tools.call('viz.dispatch', {
  verb: 'select',
  viewId: 'flown',
  field: 'airport',
  value: 'Phoenix',
  intent: 'where America West flies most',
});
// end
