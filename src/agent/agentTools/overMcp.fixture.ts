/** The tools of a dashboard behind the real server of FootTrail, and a real client of the protocol in front of it. */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { mcpServer } from 'foottrailjs/mcp';
import type { InteractionSession } from '../../session/index.js';
import { vizAgentTools, type VizAgentToolsOptions } from './index.js';
import type { ServedTools } from './types.js';

export async function clientOf(tools: ServedTools): Promise<Client> {
  const [host, tool] = InMemoryTransport.createLinkedPair();
  await mcpServer(tools, { name: 'a-dashboard', version: '1.2.3' }).connect(tool);
  const client = new Client({ name: 'a-host', version: '0.0.0' });
  await client.connect(host);
  return client;
}

export const overMcp = (session: InteractionSession, options?: VizAgentToolsOptions): Promise<Client> => clientOf(vizAgentTools(session, options));

/** What the server wrote for a call, read back. */
export const answerOf = (result: unknown): Record<string, unknown> =>
  JSON.parse((result as { content: { text: string }[] }).content[0]!.text) as Record<string, unknown>;
