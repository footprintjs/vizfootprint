import { expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { makeDashboardDef } from './dashboard.fixture.js';

it.each([
  [false, false], [true, false], [false, true], [true, true],
] as const)('serves annotations (%s) and notes (%s) independently', async (annotations, notes) => {
  const session = buildDashboard(makeDashboardDef()).createSession();
  const port = vizAsTools(session, { annotations, notes });
  const ordinary = vizAsTools(session).tools();
  expect(port.tools().slice(0, ordinary.length)).toEqual(ordinary);
  expect(port.tools().slice(ordinary.length).map(tool => tool.name)).toEqual([
    ...(annotations ? ['viz.annotate'] : []), ...(notes ? ['viz.note'] : []),
  ]);
  const finding = await port.call('viz.annotate', {
    viewId: 'scatter', finding: { kind: 'line', label: 'Reference', field: 'price', axis: 'x', at: 61 },
  });
  const note = await port.call('viz.note', { text: 'Read the chart.' });
  expect(finding).toMatchObject(annotations ? { ok: true } : { ok: false, reason: 'UNKNOWN_TOOL' });
  expect(note).toMatchObject(notes ? { ok: true, note: 'n1' } : { ok: false, reason: 'UNKNOWN_TOOL' });
  expect((await session.overview()).activeSelections).toEqual([]);
});
