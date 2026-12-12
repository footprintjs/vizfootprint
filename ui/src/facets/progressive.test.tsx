// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createDashboardContext, DashboardContextProvider, emptySelection, VizScatter } from '../index.js';
import { RENDERER_PROTOCOL_VERSION } from '../contract/types.js';
import { evenSlices } from '../charts/markLayers/index.js';
import { createScheduler, manual } from '../scheduler/index.js';
import { facetContext } from './context.js';

it('publishes a final count only when the point layer finishes painting', async () => {
  const dashboard = createDashboardContext();
  const grid = facetContext(dashboard, 'points');
  const panel = grid.mount({
    viewId: 'points', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), navigate: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn() },
  });
  const frames = manual();
  const scheduler = createScheduler({ frames });
  const draw = { scheduler: () => scheduler, slices: evenSlices({ whole: 2, size: 2 }), now: () => frames.now() };
  const data = [1, 2, 3].map(n => ({ id: String(n), x: n, y: n, row: { n }, rowIds: [String(n)] }));
  const host = document.createElement('div');
  const root = createRoot(host);
  const read = () => dashboard.read().charts[0]?.facets?.panels[0];
  try {
    flushSync(() => root.render(<DashboardContextProvider context={panel.context}>
      <VizScatter data={data} draw={draw} />
    </DashboardContextProvider>));
    grid.publish([{ panel, label: 'Group', rows: 4 }], {
      encodings: { x: 'x', y: 'y', facet: 'group' }, selection: emptySelection('points'),
      hover: null, size: { width: 600, height: 400 }, theme: {},
    }, { field: 'group' }, true, () => true);
    expect(host.querySelectorAll('.vzf-dot')).toHaveLength(2);
    expect(read()?.partial).toBe(true);
    expect(read()?.marks).toBeUndefined();
    expect(read()?.omitted).toBeUndefined();
    await vi.waitFor(() => expect(scheduler.pending()).toBeGreaterThan(0));
    frames.runSlice();
    await Promise.resolve();
    expect(host.querySelectorAll('.vzf-dot')).toHaveLength(3);
    expect(read()).toMatchObject({ rows: 4, marks: 3, omitted: 1 });
    expect(read()?.partial).toBeUndefined();
    expect(dashboard.read().charts[0]!.partial).toBeUndefined();
  } finally {
    grid.clear();
    root.unmount();
    document.querySelector('.vzf-live-region')?.remove();
  }
});
