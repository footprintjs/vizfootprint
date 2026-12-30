/**
 * The port, and an MCP server in front of it, serve a refusal for a view or a column that does not exist with the
 * closest real names on it as data (`gap.nearest`, and `nearest` on a `why` miss), the sentence
 * unchanged. Every tool that takes a view or a column reaches the session's one refusal, so the
 * port projects nothing of its own: this file is the proof, and pins what the server writes.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import { answerOf, overMcp } from './agentTools/overMcp.fixture.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';

const fresh = () => buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
const MISSPELT_VIEW = { verb: 'select', viewId: 'scater', field: 'price', value: 60 };
const MISSPELT_COLUMN = { verb: 'filter', viewId: 'scatter', field: 'prise', range: [60, 80] };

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

describe('an MCP server serves the same refusal', () => {
  it('the text it returns is the port\'s answer, `nearest` included', async () => {
    const served = answerOf(await (await overMcp(fresh())).callTool({ name: 'viz.dispatch', arguments: MISSPELT_COLUMN }));
    const port = await vizAsTools(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' })).call('viz.dispatch', MISSPELT_COLUMN);
    expect(served).toEqual(port);
    expect(served).toMatchObject({ gap: { nearest: [{ field: 'price' }] } });
  });
});
