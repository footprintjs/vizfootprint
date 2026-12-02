import { afterEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { buildDashboard, checkVizResult, VIZ_TOOL_OUTPUT_SCHEMAS, vizAsTools, vizToolNames } from '../agent/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { mcpServer, type McpServerOptions } from './index.js';

const clients: Client[] = [];
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
});

async function connect(server: Server) {
  const [host, tool] = InMemoryTransport.createLinkedPair();
  await server.connect(tool);
  const client = new Client({ name: 'viz-consumer', version: '1.0.0' });
  await client.connect(host);
  clients.push(client);
  return client;
}

async function liveCell() {
  const def = makeDashboardDef();
  const session = buildDashboard({
    ...def,
    actors: { ...def.actors, heatmap: { actor: 'user' } },
    capabilities: [{ viewId: 'heatmap', canProbe: true, encodings: ['cell'] }],
  }).createSession();
  const port = vizAsTools(session);
  const first = await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
  const cell = await port.call('viz.dispatch', {
    verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: [[100, 150], 'Formal'],
  });
  expect(first.ok).toBe(true);
  expect(cell.ok).toBe(true);
  return { session, port, args: { a: (cell.commit as { id: string }).id, b: (first.commit as { id: string }).id } };
}

const opt = { outputSchemas: ['compare'] } as const satisfies McpServerOptions;
const fixedError = { isError: true, content: [{ type: 'text', text: 'Viz compare result is unavailable.' }] };

describe('MCP compare schema opt-in', () => {
  it.each(['dotted', 'api-safe'] as const)('keeps default bytes and only decorates compare with %s names', async (style) => {
    const { session, args } = await liveCell();
    const namespace = 'store.viz';
    const name = vizToolNames({ namespace, style }).encode(namespace + '.compare');
    const native = vizAsTools(session, { namespace, names: style });
    const off = await connect(mcpServer(session, { namespace, names: style }));
    const on = await connect(mcpServer(session, { namespace, names: style, ...opt }));
    expect(JSON.stringify((await off.listTools()).tools)).toBe(JSON.stringify(native.tools()));
    const { tools } = await on.listTools();
    const descriptors = tools.filter((tool) => 'outputSchema' in tool);
    expect(descriptors).toHaveLength(1);
    expect(descriptors[0]).toMatchObject({ name, outputSchema: VIZ_TOOL_OUTPUT_SCHEMAS.compare });
    const body = await native.call(name, args);
    const legacy = { content: [{ type: 'text', text: JSON.stringify(body) }] };
    expect(await off.callTool({ name, arguments: args })).toEqual(legacy);
    expect(await on.callTool({ name, arguments: args })).toEqual({ ...legacy, structuredContent: body });
    expect(body).toMatchObject({ onlyA: [{ value: { clause: { fields: ['price', 'category'], value: [[100, 150], 'Formal'] } } }] });
    const returned = descriptors[0]!.outputSchema;
    Object.assign(returned!, { type: 'array' });
    expect((await on.listTools()).tools.find((tool) => tool.name === name)?.outputSchema).toMatchObject({ type: 'object' });
    expect(await on.callTool({ name, arguments: args })).toEqual({ ...legacy, structuredContent: body });
  });

  it('serves nested zero with the same sign in both MCP representations', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const common = { actorMeta: { actor: 'system' }, kind: 'point', cause: { requestedBy: 'system', computedBy: 'system' } } as const;
    session.log.commit({ ...common, id: 'base', parent: null, viewId: 'annotation:base', field: 'note', value: 'base' });
    session.log.commit({ ...common, id: 'tip', parent: 'base', viewId: 'analysis:sample', field: 'result',
      value: { readings: [{ zero: -0 }] } });
    const request = { name: 'viz.compare', arguments: { a: 'tip', b: 'base' } };
    const legacy = await connect(mcpServer(session));
    const enabled = await connect(mcpServer(session, opt));
    await enabled.listTools();
    const port = vizAsTools(session);
    const native = await port.call(request.name, request.arguments);
    const nestedZero = (value: unknown) =>
      (value as { onlyA: [{ value: { value: { readings: [{ zero: number }] } } }] })
        .onlyA[0].value.value.readings[0].zero;
    expect(Object.is(nestedZero(native), -0)).toBe(true);
    const advertised = await enabled.callTool(request) as { content: { text: string }[]; structuredContent: unknown };
    const parsed = JSON.parse(advertised.content[0]!.text);
    expect(Object.is(nestedZero(parsed), 0)).toBe(true);
    expect(Object.is(nestedZero(advertised.structuredContent), nestedZero(parsed))).toBe(true);
    expect(await legacy.callTool(request)).toEqual({ content: [{ type: 'text', text: JSON.stringify(native) }] });
    expect(Object.is(nestedZero(native), -0)).toBe(true);
    expect(Object.is(nestedZero(await port.call(request.name, request.arguments)), -0)).toBe(true);
  });

  it('keeps the separately granted history reply and unselected tools unchanged', async () => {
    const { session } = await liveCell();
    const grant = { session, reader: 'agent' as const, revision: '1', allows: () => true };
    const options: McpServerOptions = { as: 'agent', selectionHistory: () => grant,
      executionContext: () => ({ toolCallId: 'history-read' }) };
    const legacy = await connect(mcpServer(session, options));
    const enhanced = await connect(mcpServer(session, { ...options, ...opt }));
    const compare = (tool: { name: string }) => tool.name === 'viz.compare';
    const ordinary = (await legacy.listTools()).tools;
    expect((await enhanced.listTools()).tools.filter((tool) => !compare(tool))).toEqual(ordinary.filter((tool) => !compare(tool)));
    for (const name of ['viz.selection_changes', 'viz.paths']) {
      const request = { name, arguments: name === 'viz.paths' ? { action: 'list' } : {} };
      const previous = await legacy.callTool(request);
      expect(await enhanced.callTool(request)).toEqual(previous);
      expect(previous.structuredContent).toBeUndefined();
    }
  });

  it('serves the ordinary refusal variants alongside text', async () => {
    const { session } = await liveCell();
    const client = await connect(mcpServer(session, opt));
    await client.listTools();
    const missing = await client.callTool({ name: 'viz.compare', arguments: { a: 'ghost', b: 'main' } });
    expect(missing).toMatchObject({ structuredContent: { ok: false, gap: { op: 'compare', detail: expect.stringContaining('ghost') } } });
    const bad = await client.callTool({ name: 'viz.compare', arguments: { a: 'main' } });
    expect(bad).toMatchObject({ structuredContent: { ok: false, reason: 'PAYLOAD_INVALID' } });
    const context = await connect(mcpServer(session, { ...opt, executionContext: () => ({ toolCallId: '' }) }));
    await context.listTools();
    expect(await context.callTool({ name: 'viz.compare', arguments: { a: 'main', b: 'main' } }))
      .toMatchObject({ structuredContent: { ok: false, reason: 'PAYLOAD_INVALID', gap: { op: 'toolCall' } } });
  });

  it('withholds bad output and throwing producers behind the fixed opt-in response', async () => {
    const { session, args } = await liveCell();
    const original = await session.compare(args.a, args.b);
    const compare = vi.spyOn(session, 'compare');
    const malformed = { ...original, extra: 'inert fixture' };
    compare.mockResolvedValueOnce(malformed);
    compare.mockRejectedValueOnce(new Error('inert fixture'));
    const client = await connect(mcpServer(session, opt));
    await client.listTools();
    for (let i = 0; i < 2; i++) expect(await client.callTool({ name: 'viz.compare', arguments: args })).toEqual(fixedError);
    expect(compare).toHaveBeenCalledTimes(2);
  });

  it.each([{ fields: ['price'] }, { fields: ['price', 5] }, { fields: ['price', 'category', 'extra'] }])('rejects a malformed real field pair in the checker and SDK', async ({ fields }) => {
    const { port, args } = await liveCell();
    const result = await port.call('viz.compare', args);
    const { onlyA } = result as { onlyA: { value: { clause: { fields: unknown } } }[] };
    const malformed = structuredClone(onlyA);
    malformed[0]!.value.clause.fields = fields;
    const body = { ...result, onlyA: malformed };
    expect(checkVizResult('compare', body)).toEqual({ ok: false, problems: ['RESULT_INVALID'] });
    const server = new Server({ name: 'tuple-control', version: '1.0.0' }, { capabilities: { tools: {} } });
    const [descriptor] = port.tools().filter((tool) => tool.name === 'viz.compare');
    server.setRequestHandler(ListToolsRequestSchema, () => ({
      tools: [{ ...descriptor!, outputSchema: VIZ_TOOL_OUTPUT_SCHEMAS.compare }],
    }));
    server.setRequestHandler(CallToolRequestSchema, () => ({ content: [], structuredContent: body }));
    const client = await connect(server);
    await client.listTools();
    await expect(client.callTool({ name: 'viz.compare', arguments: args })).rejects.toThrow(/does not match the tool's output schema/);
  });
});
