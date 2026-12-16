import { vizAsTools } from 'vizfootprint';
import { session } from './connect.ts';

// show
import { tool } from '@langchain/core/tools';

const agent = vizAsTools(session, { as: 'agent', names: 'api-safe' });

export const tools = agent.tools().map(({ name, description, inputSchema }) =>
  tool(async (input) => JSON.stringify(await agent.call(name, input)), {
    name,
    description,
    schema: inputSchema,
  }));
// end
