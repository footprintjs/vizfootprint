// @vitest-environment jsdom
import { useSyncExternalStore } from 'react';
import { act, render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createDashboardContext, DashboardContextProvider, useChartDescription } from './index.js';
import { MAX_CONTEXT_CHARTS } from './store.js';

function Slot({ id, title }: { id: string; title: string }) {
  useChartDescription(() => ({ viewId: id, kind: 'bar', title, channels: { x: { field: 'city' } } }));
  return null;
}

it('keeps equal sibling descriptions when all 32 views repaint, including an older retained base', async () => {
  const dashboard = createDashboardContext();
  const renderBoard = (title: string) => <DashboardContextProvider context={dashboard}>
    {Array.from({ length: MAX_CONTEXT_CHARTS }, (_, n) =>
      <Slot key={n} id={String(n)} title={n === 12 ? title : 'City ' + n} />)}
  </DashboardContextProvider>;
  const { rerender, unmount } = render(renderBoard('First'));
  const before = dashboard.read();
  const changed = vi.fn();
  const stop = dashboard.subscribe(changed);
  const paints: string[] = [];
  function Inspector({ id }: { id: string }) {
    const read = () => dashboard.read().charts.find(chart => chart.viewId === id);
    const chart = useSyncExternalStore(dashboard.subscribe, read, read);
    paints.push(id);
    return <span>{chart?.title}</span>;
  }
  const inspectors = render(<>{before.charts.map(({ viewId }) => <Inspector key={viewId} id={viewId} />)}</>);
  paints.length = 0;
  try {
    await act(async () => rerender(renderBoard('Next')));
    const next = dashboard.read();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(paints).toEqual(['12']);
    expect(next.charts.filter((chart, i) => chart !== before.charts[i])).toEqual([next.charts[12]]);
    expect(Object.isFrozen(next.charts[12]!.channels.x)).toBe(true);
    expect(dashboard.forTurn(before)).toMatchObject({ kind: 'delta', changed: [{ index: 12 }] });
    await act(async () => rerender(renderBoard('Next')));
    expect(dashboard.read()).toBe(next);
    expect(changed).toHaveBeenCalledTimes(1);
    await act(async () => rerender(renderBoard('First')));
    expect(dashboard.forTurn(before)).toMatchObject({ kind: 'delta', changed: [] });
    expect(dashboard.forTurn(next)).toMatchObject({ kind: 'delta', changed: [{ index: 12 }] });
  } finally {
    stop();
    inspectors.unmount();
    unmount();
  }
});
