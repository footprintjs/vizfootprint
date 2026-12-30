import { session } from './connect.ts';

// show
import { mcpServer } from 'foottrailjs/mcp';
import { vizAgentTools } from 'vizfootprint';

export const server = mcpServer(vizAgentTools(session), {
  name: 'flight-delays',
  version: '1.0.0',
});
// end
