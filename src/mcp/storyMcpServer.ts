import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createStoryTool, type StoryReader, type StoryQuestion } from '../conversation/index.js';

/** Create one per authorized client. Existing dashboard sessions keep their fixed tool menu. */
export function storyMcpServer(resolve: StoryReader, ask?: StoryQuestion): Server {
  const { name, description, inputSchema, execute } = createStoryTool(resolve, ask);
  const server = new Server({ name: 'vizfootprint-story', version: '0.1.0' }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: [{ name, description, inputSchema: structuredClone(inputSchema) }],
  }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const result = params.name === name ? await execute(params.arguments) : { status: 'unknown' as const };
    return {
      content: [{ type: 'text' as const, text: JSON.stringify(result) }],
      isError: result.status !== 'ready',
    };
  });
  return server;
}
