// @vitest-environment jsdom
import { lazy, startTransition, StrictMode, Suspense } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { layerAddress } from 'vizfootprint/def';
import { createDashboardContext, DashboardContextProvider, DashboardContextScope, useChartDescription, useExpectedCharts, type DashboardSnapshot } from './index.js';
import { MAX_CONTEXT_CHARTS } from './store.js';

afterEach(cleanup);
const district = layerAddress('delivery', 'district');

function Require({ addresses }: { addresses: readonly string[] }) {
  useExpectedCharts(addresses);
  return null;
}

function Chart({ id, unavailable }: { id: string; unavailable?: string }) {
  useChartDescription(() => ({ viewId: id, kind: 'custom', channels: {}, marks: 1, unavailable }));
  return null;
}

it('accounts for a delayed layer above Suspense and publishes only its committed picture', async () => {
  const ctx = createDashboardContext();
  const seen: DashboardSnapshot[] = [];
  const stop = ctx.subscribe(() => seen.push(ctx.read()));
  let arrive!: () => void;
  const loading = new Promise<void>(resolve => { arrive = resolve; });
  const Layer = lazy(async () => { await loading; return { default: Chart }; });
  const board = render(<StrictMode><DashboardContextProvider context={ctx} expectedCharts={[district]}>
    <Require addresses={[district]} />
    <Chart id="bar" />
    <Suspense fallback="loading"><Layer id={district} /></Suspense>
  </DashboardContextProvider></StrictMode>);
  const initial = ctx.read();
  expect(initial).toMatchObject({ charts: [{ viewId: 'bar' }], omittedCharts: 1 });
  expect(JSON.stringify(initial)).not.toContain(district);
  await act(async () => { arrive(); await loading; });
  const loaded = ctx.read();
  expect(loaded).toMatchObject({ charts: [{ viewId: 'bar' }, { viewId: district }], omittedCharts: 0 });
  expect(ctx.forTurn(initial).kind).toBe('full');
  expect(seen).toEqual([initial, loaded]);
  board.unmount();
  await Promise.resolve();
  expect(seen[2]).toMatchObject({ charts: [], omittedCharts: 0 });
  stop();
});

it('respects keyed reordering, hidden data, excluded previews and declarations in other roots', () => {
  const ctx = createDashboardContext();
  const view = (ids: string[], required: string[]) => <DashboardContextProvider context={ctx}>
    <Require addresses={required} />
    {ids.map(id => <Chart key={id} id={id} />)}
    <DashboardContextProvider context={null} expectedCharts={['preview']}>
      <Require addresses={['never']} />
      <Chart id={district} />
    </DashboardContextProvider>
  </DashboardContextProvider>;
  const ids = ['rate', district];
  const app = render(view(ids, ids));
  const complete = ctx.read();
  expect(complete.omittedCharts).toBe(0);
  app.rerender(view([district, 'rate'], [district, 'rate']));
  expect(ctx.read()).toBe(complete);
  app.rerender(view(['rate'], ids));
  expect(ctx.read().omittedCharts).toBe(1);
  const layer = render(<DashboardContextScope context={ctx}><Chart id={district} /></DashboardContextScope>);
  expect(ctx.read().omittedCharts).toBe(0);
  layer.unmount();
  expect(ctx.read().omittedCharts).toBe(1);
  app.rerender(view(['rate'], []));
  expect(ctx.read().omittedCharts).toBe(0);
  app.rerender(view([], []));
  expect(ctx.read()).toMatchObject({ charts: [], omittedCharts: 0 });
});

it('ignores abandoned declarations but counts a requested raw drawing alongside a chart', async () => {
  const ctx = createDashboardContext();
  const never = new Promise<never>(() => {});
  function Gate({ waiting }: { waiting: boolean }) {
    if (waiting) throw never;
    return <svg><circle cx={8} cy={8} r={5} /></svg>;
  }
  const board = (addresses: string[], waiting = false) =>
    <DashboardContextProvider context={ctx}>
      <Chart id="bar" />
      <Suspense fallback="loading">
        <Require addresses={addresses} />
        <Gate waiting={waiting} />
      </Suspense>
    </DashboardContextProvider>;
  const app = render(board(['bar']));
  const initial = ctx.read();
  expect(initial.omittedCharts).toBe(0);
  await act(async () => { startTransition(() => app.rerender(board(['abandoned'], true))); });
  expect(ctx.read()).toBe(initial);
  app.rerender(board(['bar', 'dot']));
  expect(app.container.querySelector('circle')).not.toBeNull();
  expect(ctx.read()).toMatchObject({ omittedCharts: 1, charts: [{ viewId: 'bar' }] });
  expect(ctx.forTurn(initial).kind).toBe('full');
});

it('withdraws failed and ambiguous addresses before the output cap, counting each omitted owner once', () => {
  const ctx = createDashboardContext();
  const long = 'x'.repeat(161);
  const ids = Array.from({ length: MAX_CONTEXT_CHARTS }, (_, i) => String(i));
  const board = (strict: boolean) => <DashboardContextProvider context={ctx}
    expectedCharts={strict ? ['0', '1', long, 'missing'] : undefined}>
    {ids.map(id => <Chart key={id} id={id} unavailable={id === '1' ? 'failure' : undefined} />)}
    <Chart id="0" /><Chart id={long} />
  </DashboardContextProvider>;
  const app = render(board(true));
  expect(ctx.read().charts.map(c => c.viewId)).toEqual(ids.slice(2));
  // Both zero-address owners, a failed layer, an invalid address and an unmounted layer.
  expect(ctx.read().omittedCharts).toBe(5);
  app.rerender(board(false));
  expect(ctx.read().charts.map(c => c.viewId)).toEqual(ids);
  expect(ctx.read().charts[1]?.unavailable).toBe('failure');
  expect(ctx.read().omittedCharts).toBe(2);
});

it('pins a declaration per owner and retires only that owner when the context changes', () => {
  const first = createDashboardContext();
  const second = createDashboardContext();
  const shared = ['map'];
  const view = (ctx: typeof first) =>
    <DashboardContextProvider context={ctx} expectedCharts={shared}>{null}</DashboardContextProvider>;
  const left = render(view(first));
  const right = render(view(first));
  expect(first.read().omittedCharts).toBe(1);
  left.rerender(view(second));
  expect(first.read().omittedCharts).toBe(1);
  expect(second.read().omittedCharts).toBe(1);
  right.unmount();
  expect(first.read().omittedCharts).toBe(0);
  expect(second.read().omittedCharts).toBe(1);
});
