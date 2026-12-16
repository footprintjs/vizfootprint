import { vizAsTools } from 'vizfootprint';
import { session } from './connect.ts';

// show
const agent = vizAsTools(session, { as: 'agent', names: 'api-safe' });

// 1. Hand these to your model: names, descriptions and input schemas.
export const definitions = agent.tools();

// 2. When the model calls one, run it and send the answer back.
export const runTool = async (name: string, input: unknown) =>
  JSON.stringify(await agent.call(name, input));
// end
