import { it, expect } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { storyMcpServer } from './storyMcpServer.js';
import { createStoryTool, type StoryInput } from '../conversation/index.js';

it('MCP lists and executes the identical scoped story tool on a real linked transport', async () => {
  const d: StoryInput = {
    ref: 'team/012', scope: 'Example', from: 2021, to: 2021, order: 'highest', mode: 'totals',
    series: [{ id: 'hours', title: 'Hours', unit: 'hours', source: { title: 'Hours', url: 'https://example.org' },
      rows: [{ year: 2021, value: 20, ids: ['event/1'] }] }],
  };
  const read = (ref: string) => ref === d.ref ? d : undefined;
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'offline', version: '1' });
  const server = storyMcpServer(read);
  try {
    await server.connect(b);
    await client.connect(a);
    const { execute, ...spec } = createStoryTool(read);
    expect((await client.listTools()).tools).toEqual([spec]);
    const request = { name: spec.name, arguments: { ref: d.ref } };
    const result = await client.callTool(request);
    expect(result.isError).toBe(false);
    expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(await execute(request.arguments)) }]);
    for (const attempt of [{ name: 'wrong' }, { name: spec.name, arguments: { ref: 'other' } },
      { name: spec.name, arguments: { ref: d.ref, rows: [] } }]) {
      expect(await client.callTool(attempt)).toMatchObject({ isError: true, content: [{ text: '{"status":"unknown"}' }] });
    }
  } finally { await client.close(); await server.close(); }
});
