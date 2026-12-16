import { vizAsTools } from 'vizfootprint';
import { session } from './connect.ts';
import { step } from './hook.ts';

const s1 = (step['commit'] as { id: string }).id;
if (s1 !== 's1') throw new Error('The snippet cites s1.');

// show
const agent = vizAsTools(session, { as: 'agent', notes: true });

export const note = await agent.call('viz.note', {
  text: '[Phoenix](#s1) is where America West flies most.',
  intent: 'write the finding down',
});
// end
