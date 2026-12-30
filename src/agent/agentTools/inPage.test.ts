/** The same tools in the page, for an assistant that the browser brings: `putInPage` of FootTrail takes them as they are. */
import { expect, it } from 'vitest';
import { putInPage } from 'foottrailjs/page';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { buildDashboard } from '../index.js';
import { vizAgentTools } from './index.js';

type InPage = Parameters<Parameters<typeof putInPage>[1]['registerTool']>[0];

it('puts every tool there, and a call lands on the dashboard until they are taken away', async () => {
  const session = buildDashboard(makeDashboardDef()).createSession();
  const ids: unknown[] = [];
  const tools = vizAgentTools(session, { context: ({ id }) => { ids.push(id); return id === undefined ? undefined : { toolCallId: id, runId: 'a-run' }; } }); // as the README writes it
  const page = new Map<string, InPage>();
  const { stop } = await putInPage(tools, { registerTool: (tool) => { page.set(tool.name, tool); } });
  expect([...page.keys()]).toStrictEqual(tools.tools.map(({ name }) => name));
  expect(page.get('viz.whats_here')!.annotations).toMatchObject({ readOnlyHint: true });

  const pick = (value: string) => page.get('viz.dispatch')!.execute({ verb: 'select', viewId: 'bar', field: 'category', value });
  expect(await pick('Formal')).toMatchObject({ ok: true, commit: { value: 'Formal' } });
  expect(ids).toEqual([undefined]); // the page has no name for a call, so the step is linked to no run
  stop();
  await expect(pick('Casual')).rejects.toThrow();
  expect(session.log.records).toHaveLength(1);
});
