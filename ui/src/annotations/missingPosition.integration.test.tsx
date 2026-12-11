// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { makeDashboardDef } from '../../../src/session/dashboard.fixture.js';
import { scatterRenderer } from '../contract/renderers.js';
import { emptySelection } from '../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION } from '../contract/types.js';

it('outlines an observed zero and reports a finding on a missing scatter position', async () => {
  const rows = [
    { id: 'zero', price: 0, rating: 0 },
    { id: 'gap', price: 1, rating: null },
    { id: 'last', price: 2, rating: 3 },
  ];
  const definition = makeDashboardDef({ rows });
  const session = buildDashboard({ ...definition, data: { data: { rows, key: 'id' } } }).createSession();
  const tools = vizAsTools(session, { annotations: true });
  for (const [id, label] of [['zero', 'Observed zero'], ['gap', 'Missing ordinate'], ['last', 'Observed later']] as const) {
    const finding = { kind: 'marks', rowIds: [id], label };
    expect(await tools.call('viz.annotate', { viewId: 'scatter', finding })).toMatchObject({ ok: true });
  }
  const overview = await session.overview();
  const annotations = overview.views.find(view => view.viewId === 'scatter')!.annotations!;
  expect(overview.activeSelections).toEqual([]);

  const bounds = vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 500, 300));
  const host = document.createElement('div');
  const chart = scatterRenderer().mount(host, {
    viewId: 'scatter', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() },
  });
  try {
    chart.update({
      rows, encodings: { x: 'price', y: 'rating' }, selection: emptySelection('scatter'),
      hover: null, size: { width: 500, height: 300 }, theme: {}, annotations,
    });
    expect(host.querySelectorAll('.vzf-dot')).toHaveLength(2);
    const outlines = Array.from(host.querySelectorAll('[data-annotation-id]'), group => group.querySelectorAll('ellipse').length);
    expect(outlines).toEqual([1, 0, 1]);
    expect(host.textContent).toContain('no value to draw');
    expect(host.textContent).toContain('Missing ordinate No placement on this chart.');
  } finally {
    chart.unmount();
    bounds.mockRestore();
  }
});
