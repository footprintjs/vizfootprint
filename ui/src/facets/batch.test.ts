import { expect, it, vi } from 'vitest';
import { MAX_FACETS } from 'vizfootprint/def';
import { describe } from '../chartContext/describe.js';
import { createDashboardContext, storeFor } from '../chartContext/store.js';
import { emptySelection } from '../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION } from '../contract/types.js';
import { facetContext } from './context.js';

it('publishes a simultaneous panel draw once, keeps untouched panels and retires queued callbacks', async () => {
  const dashboard = createDashboardContext();
  const grid = facetContext(dashboard, 'dots');
  const panels = Array.from({ length: MAX_FACETS }, (_, i) => ({
    label: String(i), rows: 10, panel: grid.mount({
      viewId: 'dots', protocolVersion: RENDERER_PROTOCOL_VERSION,
      callbacks: { emit: vi.fn(), navigate: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn() },
    }),
  }));
  function paint(i: number, marks: number) {
    const { panel } = panels[i]!;
    storeFor(panel.context).commit(panel, describe({ viewId: 'dots', kind: 'scatter', channels: {}, marks }, {}));
  }
  const current = vi.fn(() => true);
  const read = () => dashboard.read().charts[0]!.facets!.panels;
  panels.forEach((_, i) => paint(i, 1));
  grid.publish(panels, {
    encodings: { x: 'x', y: 'y', facet: 'g' }, selection: emptySelection('dots'),
    hover: null, size: { width: 640, height: 480 }, theme: {},
  }, { field: 'g' }, true, current);
  expect(read().every(p => p.marks === 1)).toBe(true);
  current.mockClear();
  panels.forEach((_, i) => paint(i, 2));
  await Promise.resolve();
  const batch = read();
  expect(batch.every(p => p.marks === 2)).toBe(true);
  expect(current).toHaveBeenCalledTimes(1);
  paint(0, 3);
  await Promise.resolve();
  expect(read()[0]).toMatchObject({ marks: 3, omitted: 7 });
  expect(read().slice(1).every((p, i) => p === batch[i + 1])).toBe(true);
  expect(batch[0]!.marks).toBe(2);
  paint(0, 4);
  grid.clear();
  await Promise.resolve();
  expect(dashboard.read().charts).toEqual([]);
});
