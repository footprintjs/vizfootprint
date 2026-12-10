// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { buildDashboard, layerAddress } from 'vizfootprint/def';
import { vizAsTools } from 'vizfootprint/agent';
import { makeNetworkDef } from '../../../src/def/network.fixture.js';
import { VizBar } from '../charts/VizBar.js';
import { MarkWarningLayer } from '../charts/frameWarnings/WarningList.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { ChartFindings } from './ChartFindings.js';

it('keeps an addressed finding on its own layer when a sibling paints the same row id', async () => {
  const session = buildDashboard(makeNetworkDef()).createSession();
  const target = layerAddress('net', 'nodes');
  const tools = vizAsTools(session, { annotations: true });
  const finding = { kind: 'marks', rowIds: ['flu'], label: 'Shared key' };
  expect(await tools.call('viz.annotate', { viewId: target, finding })).toMatchObject({ ok: true });
  const adapter = createSessionView(sessionSource(session));
  const size = vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 640, 400));
  try {
    await adapter.refresh();
    const annotations = (await session.overview()).views[0]!.annotations!;
    expect(annotations).toMatchObject([{ layerId: 'nodes', ...finding }]);
    const chart = <VizBar data={[{ category: 'A', count: 2, rowIds: ['flu'] }]} field="group"/>;
    const { container } = render(<ChartFindings findings={annotations}>
      <MarkWarningLayer layer="edges">{chart}</MarkWarningLayer>
      <MarkWarningLayer layer="nodes">{chart}</MarkWarningLayer>
    </ChartFindings>);
    expect(container.querySelectorAll('.vzf-bar')).toHaveLength(2);
    expect(container.querySelectorAll('[data-annotation-id] rect')).toHaveLength(1);
    await adapter.removeAnnotation!('net', annotations[0]!.id);
    expect(session.log.records.at(-1)!.field).toBe(target);
    expect((await session.overview()).views[0]!.annotations).toBeUndefined();
  } finally { adapter.dispose(); cleanup(); size.mockRestore(); }
});
