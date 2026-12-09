/**
 * The port and the MCP server serve a refusal for a view or a column that does not exist with the
 * closest real names on it as data (`gap.nearest`, and `nearest` on a `why` miss), the sentence
 * unchanged. Every tool that takes a view or a column reaches the session's one refusal, so the
 * port projects nothing of its own: this file is the proof, and pins the MCP server's bytes.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildDashboard, vizAsTools } from './index.js';
import { mcpServer } from '../mcp/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';

const fresh = () => buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
const MISSPELT_VIEW = { verb: 'select', viewId: 'scater', field: 'price', value: 60 };
const MISSPELT_COLUMN = { verb: 'filter', viewId: 'scatter', field: 'prise', range: [60, 80] };

const clients: Client[] = [];
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
});

describe('the port serves `nearest` on the refusal', () => {
  it('dispatch: a misspelt view and a misspelt column', async () => {
    const port = vizAsTools(fresh());
    expect(await port.call('viz.dispatch', MISSPELT_VIEW)).toMatchObject({
      ok: false, verb: 'select',
      gap: { code: 'needs-view', detail: 'no declared view "scater"', target: 'scater', nearest: [{ viewId: 'scatter', label: 'Price × rating' }] },
    });
    expect(await port.call('viz.dispatch', MISSPELT_COLUMN)).toMatchObject({
      ok: false, verb: 'filter',
      gap: { code: 'needs-column', detail: 'no column "prise" in table "data"', target: 'prise', nearest: [{ field: 'price' }] },
    });
  });

  it('why: a view no address answers to', async () => {
    const port = vizAsTools(fresh());
    expect(await port.call('viz.why', { target: { kind: 'chart', viewId: 'barr' } })).toEqual({
      ok: false, missing: 'no-such-target', target: { kind: 'chart', viewId: 'barr' }, nearest: [{ viewId: 'bar', label: 'Category' }],
    });
  });

  it('nothing close: no key', async () => {
    const reply = await vizAsTools(fresh()).call('viz.dispatch', { ...MISSPELT_VIEW, viewId: 'qwzxkvbnmplh' }) as { gap: Record<string, unknown> };
    expect('nearest' in reply.gap).toBe(false);
  });

  it('the descriptions say it in one clause each', () => {
    const tools = vizAsTools(fresh()).tools();
    expect(tools.find((t) => t.name === 'viz.dispatch')!.description).toContain('the closest real names on `gap.nearest`');
    expect(tools.find((t) => t.name === 'viz.why')!.description).toContain('whose `nearest` lists the closest real ones');
  });
});

describe('the MCP server serves the same refusal', () => {
  it('the text it returns is the port\'s answer, `nearest` included', async () => {
    const session = fresh();
    const [host, tool] = InMemoryTransport.createLinkedPair();
    await mcpServer(session).connect(tool);
    const client = new Client({ name: 'viz-consumer', version: '1.0.0' });
    await client.connect(host);
    clients.push(client);
    const served = await client.callTool({ name: 'viz.dispatch', arguments: MISSPELT_COLUMN }) as { content: { type: string; text: string }[] };
    const port = await vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' })).call('viz.dispatch', MISSPELT_COLUMN);
    expect(JSON.parse(served.content[0]!.text)).toEqual(port);
    expect(JSON.parse(served.content[0]!.text).gap.nearest).toEqual([{ field: 'price' }]);
  });
});
