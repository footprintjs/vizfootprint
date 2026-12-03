/**
 * The dogfood proof: vizfootprint/mcp really is an MCP server. A genuine MCP
 * Client (from @modelcontextprotocol/sdk) connects over an in-memory transport
 * and drives the live session — tools/list + tools/call — with zero
 * framework-specific glue, exposing the SAME verb set as `vizAsTools` (family
 * dual-surface parity).
 */
import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildDashboard, vizAsTools } from '../agent/index.js';
import { mcpServer } from './index.js';
import type { McpServerOptions } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import type { InteractionSession } from '../session/index.js';

function freshSession(): InteractionSession {
  return buildDashboard(makeDashboardDef()).createSession();
}

async function connectClient(session: InteractionSession, opts?: McpServerOptions, sessionId?: string) {
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  if (sessionId !== undefined) serverT.sessionId = sessionId;
  const server = mcpServer(session, opts);
  await server.connect(serverT);
  const client = new Client({ name: 'test-host', version: '0.0.0' });
  await client.connect(clientT);
  return client;
}

// The SDK's CallToolResult is a union; narrow to the text-content arm.
const text = (res: unknown) =>
  JSON.parse(((res as { content: { type: string; text: string }[] }).content[0]!).text) as Record<string, unknown>;

describe('mcpServer — a real MCP server backed by a live session', () => {
  it('only a trusted host bridge, never transport or model ids, supplies exact agent identity', async () => {
    const session = freshSession();
    const frame = { toolCallId: 'native-call', runId: 'native-run', runtimeStageId: 'tool-calls#22' };
    const requests: unknown[] = [];
    const client = await connectClient(session, {
      agentEventLog: () => [frame],
      executionContext: (request) => { requests.push(request); return frame; },
    }, 'transport-session');
    const args = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };
    // an identity among the model's arguments is not an argument the tool lists: the call is refused and lands nothing
    const spoofed = text(await client.callTool({ name: 'viz.dispatch', arguments: { ...args, agentCall: { toolCallId: 'spoof', runId: 'spoof' } } }));
    expect(spoofed).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(session.log.records).toEqual([]);
    requests.length = 0;
    await client.callTool({ name: 'viz.dispatch', arguments: args });
    expect(session.log.records[0]!.agentCall).toEqual({ toolCallId: 'native-call', runId: 'native-run' });
    expect(text(await client.callTool({ name: 'viz.why', arguments: { target: { kind: 'selection', viewId: 'bar' } } }))).toMatchObject({ threaded: true, agent: frame });
    expect(requests[0]).toMatchObject({ name: 'viz.dispatch', sessionId: 'transport-session' });
    const unlinked = freshSession();
    const ordinary = await connectClient(unlinked);
    await ordinary.callTool({ name: 'viz.dispatch', arguments: args });
    expect(unlinked.log.records[0]!.agentCall).toBeUndefined();
    const absent = freshSession();
    const noEvidence = await connectClient(absent, { executionContext: () => undefined });
    await noEvidence.callTool({ name: 'viz.dispatch', arguments: args });
    expect(absent.log.records[0]!.agentCall).toBeUndefined();
  });

  it('tools/list returns the FIXED nine semantic tools', async () => {
    const client = await connectClient(freshSession());
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual([
      'viz.whats_here',
      'viz.dispatch',
      'viz.declare_analysis',
      'viz.why',
      'viz.fork',
      'viz.bookmark',
      'viz.paths',
      'viz.compare',
      'viz.propose_chart',
    ]);
  });

  it('MCP tool set is IDENTICAL to vizAsTools (family dual-surface parity)', async () => {
    const session = freshSession();
    const portNames = vizAsTools(session).tools().map((t) => t.name);
    const client = await connectClient(freshSession());
    const mcpNames = (await client.listTools()).tools.map((t) => t.name);
    expect(mcpNames).toEqual(portNames);
  });

  it('tools/call routes to the session — dispatch a select, get the commit back as data', async () => {
    const client = await connectClient(freshSession());
    const res = await client.callTool({
      name: 'viz.dispatch',
      arguments: { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' },
    });
    const payload = text(res);
    expect(payload['ok']).toBe(true);
    expect((payload['commit'] as { value: unknown }).value).toBe('Formal');
  });

  it('drives the full R4 task over MCP — cluster + correlation, ledger read back', async () => {
    const client = await connectClient(freshSession());
    await client.callTool({ name: 'viz.declare_analysis', arguments: { analysisId: 'clustering' } });
    await client.callTool({ name: 'viz.dispatch', arguments: { verb: 'select', viewId: 'cluster', field: 'cluster_id', value: 2 } });
    await client.callTool({ name: 'viz.declare_analysis', arguments: { analysisId: 'correlation' } });
    const here = text(await client.callTool({ name: 'viz.whats_here', arguments: {} }));
    expect((here['fdr'] as { tests: number }).tests).toBe(1);
  });

  it('the tool array is byte-identical across calls (cache-stable, no list_changed)', async () => {
    const session = freshSession();
    const client = await connectClient(session);
    const before = JSON.stringify((await client.listTools()).tools);
    await client.callTool({ name: 'viz.dispatch', arguments: { verb: 'select', viewId: 'bar', field: 'category', value: 'Work' } });
    const after = JSON.stringify((await client.listTools()).tools);
    expect(after).toBe(before);
  });

  it('why over MCP comes back as a machine-shaped cross-tier result (not isError)', async () => {
    const client = await connectClient(freshSession());
    // An unknown column on a fresh session is a TYPED miss — a normal result the
    // model reads, never an isError crash, and never a fabricated slice.
    const res = await client.callTool({ name: 'viz.why', arguments: { target: 'rowCount' } });
    expect(res.isError).toBeFalsy();
    expect(text(res)).toEqual({ ok: false, missing: 'no-such-target', target: { kind: 'column', column: 'rowCount' } });
  });

  it('why over MCP returns a threaded slice once an analysis has materialized the column', async () => {
    const client = await connectClient(freshSession());
    await client.callTool({ name: 'viz.declare_analysis', arguments: { analysisId: 'clustering' } });
    const res = await client.callTool({ name: 'viz.why', arguments: { target: 'cluster_id' } });
    expect(res.isError).toBeFalsy();
    const slice = text(res);
    expect(slice['ok']).toBe(true);
    expect(slice['targetKind']).toBe('column');
    // machine-shaped: a flat {tier,id,kind} commit array, no prose.
    expect(Array.isArray(slice['commits'])).toBe(true);
  });

  it('routes paths + compare (BR-1) — branch by name over MCP, then read the structured diff', async () => {
    const client = await connectClient(freshSession());
    const a = text(await client.callTool({ name: 'viz.dispatch', arguments: { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' } }));
    const aId = (a['commit'] as { id: string }).id;
    await client.callTool({ name: 'viz.dispatch', arguments: { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130] } });
    await client.callTool({ name: 'viz.fork', arguments: { fromCommitId: aId } });
    await client.callTool({ name: 'viz.dispatch', arguments: { verb: 'select', viewId: 'bar', field: 'category', value: 'Casual', intent: 'premium focus' } });

    const listed = text(await client.callTool({ name: 'viz.paths', arguments: { action: 'list' } }));
    expect(listed['current']).toBe('premium-focus');
    expect((listed['paths'] as { name: string }[]).map((p) => p.name).sort()).toEqual(['main', 'premium-focus']);

    const switched = text(await client.callTool({ name: 'viz.paths', arguments: { action: 'switch', name: 'main' } }));
    expect(switched['ok']).toBe(true);

    const cmp = text(await client.callTool({ name: 'viz.compare', arguments: { a: 'main', b: 'premium-focus' } }));
    expect(cmp['ok']).toBe(true);
    expect(cmp['ancestor']).toBe(aId);
    expect((cmp['changed'] as { key: string }[]).map((c) => c.key)).toEqual(['selection:bar']);
    expect((cmp['a'] as { rows: number }).rows).toBe(7);
    expect((cmp['b'] as { rows: number }).rows).toBe(8);

    // whats_here surfaces the current path over MCP too
    const here = text(await client.callTool({ name: 'viz.whats_here', arguments: {} }));
    expect((here['paths'] as { current: string }).current).toBe('main');
  });

  it('LY-2 root fix, MCP parity: a "layout:<scope>" navigate lands a real fold-carried commit over the wire, then reads back through whats_here', async () => {
    const client = await connectClient(freshSession());
    const res = await client.callTool({
      name: 'viz.dispatch',
      arguments: { verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus', intent: 'layout = focus' },
    });
    expect(res.isError).toBeFalsy();
    const payload = text(res);
    expect(payload['ok']).toBe(true);
    expect(payload['navigatedTo']).toBe('layout:dashboard');
    expect((payload['commit'] as { field: string; value: unknown }).field).toBe('preset');
    expect((payload['commit'] as { field: string; value: unknown }).value).toBe('focus');

    const here = text(await client.callTool({ name: 'viz.whats_here', arguments: {} }));
    expect(here['layouts']).toEqual({ dashboard: { preset: 'focus' } });
  });

  it('an unknown tool comes back as isError, never a crash', async () => {
    const client = await connectClient(freshSession());
    const res = await client.callTool({ name: 'viz.push_dom_event', arguments: {} });
    expect(res.isError).toBe(true);
  });

  it('routes propose_chart (RP-3) — a valid chart is ledgered; a transform spec comes back as a NORMAL gap, not isError', async () => {
    const client = await connectClient(freshSession());
    const spec = {
      mark: { type: 'circle' },
      params: [{ name: 'b', select: { type: 'interval', encodings: ['x'] } }],
      encoding: { x: { field: 'price', type: 'quantitative' }, y: { field: 'rating', type: 'quantitative' } },
    };
    const ok = await client.callTool({ name: 'viz.propose_chart', arguments: { id: 'pr', spec, rationale: 'price vs rating' } });
    expect(ok.isError).toBeFalsy();
    const okPayload = text(ok);
    expect(okPayload['ok']).toBe(true);
    expect(okPayload['chartId']).toBe('pr');
    expect(okPayload['ledgered']).toBe(true);

    // whats_here surfaces the chart over MCP
    const here = text(await client.callTool({ name: 'viz.whats_here', arguments: {} }));
    expect((here['charts'] as unknown[]).length).toBe(1);

    // a transform-carrying spec is a typed gap the model reads — a normal result, never isError.
    const bad = await client.callTool({
      name: 'viz.propose_chart',
      arguments: { id: 'agg', spec: { ...spec, transform: [{ aggregate: [] }] } },
    });
    expect(bad.isError).toBeFalsy();
    const badPayload = text(bad);
    expect(badPayload['ok']).toBe(false);
    expect((badPayload['gap'] as { code: string }).code).toBe('chart-transforms-not-owned');
  });
});

describe('D30 — cell-select MCP parity (the compound cell rides the same wire)', () => {
  it('a cell dispatch over MCP lands ONE compound commit and reads back through whats_here', async () => {
    const base = makeDashboardDef();
    const session = buildDashboard({
      ...base,
      actors: { ...base.actors, heatmap: { actor: 'user', label: 'Price × category heatmap' } },
      capabilities: [...(base.capabilities ?? []), { viewId: 'heatmap', canProbe: true, encodings: ['cell'] }],
    }).createSession();
    const client = await connectClient(session);

    // the schema the MCP host sees carries the cell form (schema parity with vizAsTools)
    const { tools } = await client.listTools();
    const dispatchTool = tools.find((t) => t.name === 'viz.dispatch')!;
    const props = (dispatchTool.inputSchema as { properties?: Record<string, unknown> }).properties ?? {};
    expect(Object.keys(props)).toContain('fields');
    expect(Object.keys(props)).toContain('values');

    const res = text(
      await client.callTool({
        name: 'viz.dispatch',
        arguments: { verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: [[100, 150], 'Formal'] },
      }),
    );
    expect(res['ok']).toBe(true);
    const commit = res['commit'] as { kind: string; predicateSQL: string };
    expect(commit.kind).toBe('cell');
    expect(commit.predicateSQL).toBe(`(("price" BETWEEN 100 AND 150) AND ("category" IN ('Formal')))`);
    expect(session.log.records).toHaveLength(1); // one gesture = one commit, over MCP too

    const here = text(await client.callTool({ name: 'viz.whats_here', arguments: {} }));
    const selections = here['activeSelections'] as { kind: string; fields?: unknown }[];
    expect(selections[0]!.kind).toBe('cell');
    expect(selections[0]!.fields).toEqual(['price', 'category']);
  });

  it('serves the exact admitted history text and keeps a failed host lookup bounded', async () => {
    const session = freshSession();
    const grant = { session, reader: 'agent' as const, revision: '1', allows: () => true };
    let fail = false;
    const client = await connectClient(session, { as: 'agent', selectionHistory: () => grant,
      executionContext() { if (fail) throw Error('private host detail'); return { toolCallId:'history-read' }; },
    });
    try {
      expect((await client.listTools()).tools.at(-1)?.name).toBe('viz.selection_changes');
      const call = () => client.callTool({name:'viz.selection_changes'});
      const response = await call();
      const content = response.content as {type:string; text:string}[];
      const body = content[0]!.text;
      expect(JSON.parse(body)).toMatchObject({status:'ready',entries:[]});
      expect(body).toBe(JSON.stringify(JSON.parse(body),null,1));
      fail = true;
      const refused = await call();
      expect(refused.isError).toBe(true);
      expect(refused.content).toEqual([{type:'text',text:'Selection history is unavailable.'}]);
    } finally {
      await client.close();
    }
  });
});
