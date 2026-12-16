import { vizAsTools } from 'vizfootprint';
import { session } from './connect.ts';

// show
const agent = vizAsTools(session, { as: 'agent' });

// Hand these to your model with its other tools.
export const definitions = agent.tools();

// The first look reads the whole picture.
const look = await agent.call('viz.whats_here', {});

// A later look reads only what has changed since.
export const changes = await agent.call('viz.whats_here', { since: look.asOf });
// end
