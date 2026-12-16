import { vizAsTools } from 'vizfootprint';
import { session } from './connect.ts';

// show
const agent = vizAsTools(session, { as: 'agent', names: 'api-safe' });

// Pass these as `tools` in the chat request.
export const tools = agent.tools().map(({ name, description, inputSchema }) => ({
  type: 'function' as const,
  function: { name, description, parameters: inputSchema },
}));

// Run each call in the reply, and send the answer back as a `tool` message.
export const run = async (call: { name: string; arguments: string }) =>
  JSON.stringify(await agent.call(call.name, JSON.parse(call.arguments)));
// end
