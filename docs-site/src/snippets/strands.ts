import { vizAsTools } from 'vizfootprint';
import { session } from './connect.ts';

// show
import { tool } from '@strands-agents/sdk';

const agent = vizAsTools(session, { as: 'agent', names: 'api-safe' });

export const tools = agent.tools().map(({ name, description, inputSchema }) =>
  tool({
    name,
    description,
    inputSchema,
    callback: async (input) => JSON.stringify(await agent.call(name, input)),
  }));
// end
