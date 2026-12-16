// @vitest-environment jsdom
import { StrictMode, useLayoutEffect, useMemo } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDashboardContext } from '../chartContext/store.js';
import type { MarkFrame } from '../contract/locate.js';
import { bindChartContext } from './bind.js';
import type { BoundDescription, ContextSink } from './types.js';
import { visxAdapter } from './visx.js';

beforeEach(() => { vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 10, 10)); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.replaceChildren(); });
const west = { key: 'private', label: 'West', measure: 3 };
const sales: BoundDescription = { kind: 'bar', channels: { y: { field: 'sales', unit: 'USD' } } };
const svg = 'http://www.w3.org/2000/svg';

describe('visx dashboard adapter', () => {
  it('pairs committed refs and layout metadata under StrictMode and supports a hidden then restored SVG', () => {
    const dashboard = createDashboardContext();
    let read!: () => MarkFrame | undefined;
    function Plot({ amount }: { amount?: number }) {
      const adapter = useMemo(() => visxAdapter(), []);
      useLayoutEffect(() => bindChartContext(dashboard, {
        viewId: 'amounts', adapter,
        marks: () => ({ attach(reader) { read = reader; return () => {}; } }),
      }).dispose, [adapter]);
      useLayoutEffect(() => adapter.commit({ ...sales, title: 'Sales ' + amount, omitted: 2 }));
      return amount === undefined ? null : <svg ref={adapter.root}>
        <rect ref={adapter.bar({ ...west, measure: amount, outline: 'selected' })} />
      </svg>;
    }
    const view = render(<StrictMode><Plot amount={3} /></StrictMode>);
    expect(dashboard.read().charts).toMatchObject([{
      viewId: 'amounts', title: 'Sales 3', marks: 1, omitted: 2, channels: sales.channels, selections: [],
    }]);
    expect(read()).toMatchObject({ omitted: 2, marks: [{ ...west, outline: 'selected' }] });
    expect(JSON.stringify(dashboard.read())).not.toContain(west.key);
    view.rerender(<StrictMode><Plot amount={7} /></StrictMode>);
    expect(read()?.marks[0]).toMatchObject({ measure: 7 });
    expect(dashboard.read().charts[0]?.title).toBe('Sales 7');
    view.rerender(<StrictMode><Plot /></StrictMode>);
    expect(read()).toBeUndefined();
    expect(dashboard.read()).toMatchObject({ charts: [], omittedCharts: 1 });
    view.rerender(<StrictMode><Plot amount={8} /></StrictMode>);
    expect(read()?.marks[0]).toMatchObject({ measure: 8 });
    view.unmount();
    expect(read()).toBeUndefined();
    expect(dashboard.read()).toMatchObject({ charts: [], omittedCharts: 0 });
  });

  it('does not publish partial or abandoned updates, or revive an earlier reader after rebinding', () => {
    const adapter = visxAdapter();
    const host = { commit: vi.fn<ContextSink['commit']>(), invalidate: vi.fn(), dispose: vi.fn() };
    const plot = document.createElementNS(svg, 'g');
    const circle = document.createElementNS(svg, 'circle');
    const point = adapter.point(west);
    plot.append(circle);
    document.body.append(plot);
    adapter.root(plot);
    point(circle);
    const description: BoundDescription = { kind: 'scatter', channels: {} };
    adapter.commit(description);
    const stop = adapter(host);
    expect(() => adapter(host)).toThrow(/one visx adapter/);
    expect(host.commit).not.toHaveBeenCalled();
    adapter.commit(description);
    const first = host.commit.mock.calls[0]![1]!;
    adapter.point({ ...west, measure: 99 }); // A render that did not commit.
    expect(first()).toMatchObject({ omitted: 0, marks: [{ ...west, element: circle }] });
    circle.style.fill = 'none';
    circle.style.stroke = 'none';
    expect(first()).toBeUndefined();
    circle.removeAttribute('style');
    circle.remove();
    expect(first()).toBeUndefined();
    plot.append(circle);
    point(null);
    point(circle);
    expect(first()).toBeUndefined();
    expect(host.invalidate).toHaveBeenCalledOnce();
    expect(host.commit).toHaveBeenCalledOnce();
    adapter.commit(description);
    const before = host.commit.mock.calls[1]![1]!;
    stop();
    const next = adapter(host);
    stop();
    adapter.commit(description);
    expect(before()).toBeUndefined();
    expect(host.commit.mock.calls[2]![1]!()?.marks[0]).toMatchObject(west);
    next();
    expect(host.dispose).toHaveBeenCalledTimes(2);
  });

  it('hands on how a mark of the host’s own is read out: with plain digits, or rounded as a mean', () => {
    const adapter = visxAdapter();
    const host = { commit: vi.fn<ContextSink['commit']>(), invalidate: vi.fn(), dispose: vi.fn() };
    adapter(host);
    const plot = document.createElementNS(svg, 'svg');
    document.body.append(plot);
    adapter.root(plot);
    [{}, { plain: true }, { mean: true }, { plain: true, mean: true }, { plain: false, mean: false }].forEach((said, index) => {
      const bar = plot.appendChild(document.createElementNS(svg, 'rect'));
      adapter.bar({ ...west, key: `k${index}`, label: `West ${index}`, ...said })(bar);
    });
    adapter.commit(sales);
    const marks = host.commit.mock.lastCall![1]!()!.marks as readonly { readonly plain?: boolean; readonly mean?: boolean }[];
    expect(marks.map(({ plain, mean }) => ({ plain, mean }))).toEqual([
      { plain: undefined, mean: undefined }, { plain: true, mean: undefined }, { plain: undefined, mean: true },
      { plain: true, mean: true }, { plain: undefined, mean: undefined },
    ]);
  });

  it('withholds obsolete elements and overly dense frames instead of reporting a subset', () => {
    const adapter = visxAdapter();
    const host = { commit: vi.fn(), invalidate: vi.fn(), dispose: vi.fn() };
    const stop = adapter(host);
    const plot = document.createElementNS(svg, 'svg');
    const rect = document.createElementNS(svg, 'rect');
    document.body.append(plot);
    adapter.root(plot);
    adapter.bar(west)(rect);
    adapter.commit(sales);
    expect(host.invalidate).toHaveBeenCalledOnce();
    plot.append(rect);
    adapter.commit({ ...sales, omitted: -1 });
    adapter.commit({ ...sales, omitted: 0.5 });
    adapter.bar({ ...west, key: 'same label' })(rect);
    adapter.commit(sales);
    for (let i = 0; i < 512; i++) adapter.bar(west)(rect);
    adapter.commit(sales);
    expect(host.invalidate).toHaveBeenCalledTimes(5);
    expect(host.commit).not.toHaveBeenCalled();
    stop();
  });

  it('keeps a newer render committed from inside an older metadata getter', () => {
    const dashboard = createDashboardContext();
    const adapter = visxAdapter();
    let read!: () => MarkFrame | undefined;
    const binding = bindChartContext(dashboard, {
      viewId: 'sales', adapter, marks: () => ({ attach(reader) { read = reader; return () => {}; } }),
    });
    const plot = document.createElementNS(svg, 'svg');
    const rect = document.createElementNS(svg, 'rect');
    plot.append(rect);
    document.body.append(plot);
    const old = adapter.bar(west);
    const next = adapter.bar({ key: 'east', label: 'East', measure: 9 });
    old(rect);
    adapter.root(plot);
    adapter.commit(sales);
    adapter.commit({
      ...sales, title: 'Obsolete',
      get omitted() {
        old(null);
        next(rect);
        adapter.commit({ ...sales, title: 'Current' });
        return 0;
      },
    });
    expect(dashboard.read().charts[0]?.title).toBe('Current');
    expect(read()?.marks[0]).toMatchObject({ label: 'East', measure: 9 });
    expect(() => adapter.commit({
      ...sales, get omitted(): never {
        adapter.commit({ ...sales, title: 'Newer' });
        throw Error('old render');
      },
    })).toThrow('old render');
    expect(dashboard.read().charts[0]?.title).toBe('Newer');
    expect(() => adapter.commit({ ...sales, get omitted(): never { throw Error('failed render'); } })).toThrow('failed render');
    expect(dashboard.read()).toMatchObject({ charts: [], omittedCharts: 1 });
    expect(read()).toBeUndefined();
    binding.dispose();
  });
});
