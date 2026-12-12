// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { layerAddress } from 'vizfootprint/def';
import { createDashboardContext, DashboardContextProvider, useChartDescription } from './index.js';
import { LayerIdentity } from './useChartDescription.js';

it('addresses a custom layer without evaluating its details getter, then reads a safe replacement', () => {
  const address = layerAddress('panel', 'east');
  const context = createDashboardContext({ metadata: { [address]: { title: 'East' } } });
  const read = vi.fn(() => ({ secret: 'private' }));
  function Layer({ safe }: { safe: boolean }) {
    useChartDescription(() => {
      const base = { viewId: 'panel', kind: 'bar' as const, channels: {}, marks: 2 };
      return safe ? { ...base, details: { group: 'A' } } :
        Object.defineProperty(base, 'details', { get: read, enumerable: true });
    });
    return null;
  }
  const picture = (safe: boolean) => <DashboardContextProvider context={context}>
    <LayerIdentity.Provider value={{ viewId: 'panel', layerId: 'east' }}>
      <Layer safe={safe} />
    </LayerIdentity.Provider>
  </DashboardContextProvider>;
  const { rerender, unmount } = render(picture(false));
  try {
    expect(read).not.toHaveBeenCalled();
    const first = context.read().charts[0];
    expect(first).toMatchObject({ viewId: address, title: 'East', details: undefined, partial: true, marks: 2 });
    rerender(picture(true));
    const next = context.read().charts[0];
    expect(next).toMatchObject({ viewId: address, details: { group: 'A' } });
    expect(next?.partial).toBeUndefined();
    expect(first?.details).toBeUndefined();
  } finally {
    unmount();
  }
});
