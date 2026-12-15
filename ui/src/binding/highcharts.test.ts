// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDashboardContext } from '../chartContext/store.js';
import type { MarkFrame } from '../contract/locate.js';
import { bindChartContext } from './bind.js';
import { highchartsAdapter } from './highcharts.js';
import type { BoundDescription, ContextSink } from './types.js';

beforeEach(() => { vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 10, 10)); });
afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); });

function example() {
  const container = document.createElement('div');
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  container.append(element);
  document.body.append(container);
  const point = { x: 1, category: 'West', y: 4, visible: true, selected: false, graphic: { element } };
  const axis = { getExtremes: () => ({ min: 0, max: 50 }) };
  const plot = { type: 'column', xAxis: axis, yAxis: axis, visible: true, points: [point, { ...point, x: 99 }] };
  const chart = { container, series: [plot] };
  const events = new Map<string, () => void>();
  const addEvent = (target: unknown, name: string, listener: () => void) => {
    expect(target).toBe(chart);
    events.set(name, listener);
    return () => events.delete(name);
  };
  const description: BoundDescription = { kind: 'bar', title: 'Orders', channels: { x: { field: 'region' } } };
  return { chart, plot, point, events, addEvent, description };
}

describe('Highcharts dashboard adapter', () => {
  it('publishes settled counts and host filters, with a live outline and no unpainted measure', () => {
    const { chart, plot, point, events, addEvent, description } = example();
    const dashboard = createDashboardContext();
    const predicate = vi.fn(() => true);
    let title = 'Filtered orders';
    const metadata = (): BoundDescription => ({
      ...description, title,
      get details(): never { throw new Error('An adapter cannot read a details getter'); },
      selection: {
        selfClauseId: 'sales', resolve: 'intersect',
        clauses: new Map([['calendar', { kind: 'point', field: 'year', value: 2025, predicate }]]),
      },
    });
    let read!: () => MarkFrame | undefined;
    const detach = vi.fn();
    const binding = bindChartContext(dashboard, {
      viewId: 'sales', adapter: highchartsAdapter(chart, addEvent, metadata),
      marks: () => ({ attach(reader) { read = reader; return detach; } }),
    });
    const redraw = events.get('render')!;
    const first = dashboard.read();
    expect(first.charts).toMatchObject([{
      title, marks: 1, omitted: 1, channels: description.channels,
      selections: [{ source: 'calendar', field: 'year', value: 2025, effect: 'filter' }],
    }]);
    expect(read()).toMatchObject({ marks: [{ measure: 4, outline: 'none' }], omitted: 1 });
    point.selected = true;
    expect(read()?.marks[0]).toMatchObject({ outline: 'selected' });
    chart.container.remove();
    expect(read()).toBeUndefined();
    document.body.append(chart.container);
    expect(dashboard.read()).toBe(first);
    point.y = 13;
    title = 'Adjusted orders';
    expect(read()).toBeUndefined();
    redraw();
    expect(dashboard.read().charts[0]?.title).toBe(title);
    expect(read()?.marks[0]).toMatchObject({ measure: 13 });
    plot.visible = false;
    redraw();
    expect(dashboard.read()).toMatchObject({ charts: [], omittedCharts: 1 });
    expect(read()).toBeUndefined();
    plot.visible = true;
    plot.type = 'line';
    redraw();
    expect(dashboard.read()).toMatchObject({ charts: [], omittedCharts: 1 });
    plot.type = 'bar';
    redraw();
    expect(dashboard.read().charts).toHaveLength(1);
    events.get('destroy')!();
    binding.dispose();
    redraw(); // An already queued render after destruction cannot reattach.
    expect(dashboard.read()).toMatchObject({ charts: [], omittedCharts: 0 });
    expect(read()).toBeUndefined();
    expect(events.size).toBe(0);
    expect(detach).toHaveBeenCalledOnce();
    expect(predicate).not.toHaveBeenCalled();
  });

  it('ties each point reader to its drawing, even if metadata triggers another render', () => {
    const { chart, plot, point, events, addEvent } = example();
    plot.type = 'line';
    const commit = vi.fn<ContextSink['commit']>();
    const dispose = vi.fn();
    const invalidate = vi.fn();
    let nested = false;
    const stop = highchartsAdapter(chart, addEvent, () => {
      const title = String(point.y);
      if (nested) {
        nested = false;
        point.y++;
        events.get('render')!();
      }
      return { kind: 'line', channels: {}, title };
    }, { marks: 'points' })({ commit, dispose, invalidate });
    const read = commit.mock.calls[0]![1]!;
    expect(read()?.marks[0]).toMatchObject({ key: 'line:1', measure: 4 });
    nested = true;
    events.get('render')!();
    expect(commit).toHaveBeenCalledTimes(2);
    expect(commit.mock.calls[1]![0].title).toBe('5');
    expect(read()).toBeUndefined();
    stop();
    expect(commit.mock.calls[1]![1]!()).toBeUndefined();
    expect(dispose).toHaveBeenCalledOnce();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('cleans up a failed first description and never invalidates a replacement after destroy', () => {
    const { chart, events, addEvent, description } = example();
    const sink = { commit: vi.fn(), dispose: vi.fn(), invalidate: vi.fn() };
    const failure = () => { throw Error('description'); };
    expect(() => highchartsAdapter(chart, addEvent, failure)(sink)).toThrow('description');
    expect(sink.invalidate).toHaveBeenCalledOnce();
    expect(events.size).toBe(0);
    const adapter = highchartsAdapter(chart, addEvent, () => {
      if (sink.commit.mock.calls.length) {
        events.get('destroy')!();
        failure();
      }
      return description;
    });
    adapter(sink);
    expect(events.get('render')).toThrow('description');
    expect(events.size).toBe(0);
    expect(sink.invalidate).toHaveBeenCalledOnce();
  });

  it('withholds a failed draw even after the axis recovers, until a new render lands', () => {
    const { plot, chart, events, addEvent, description } = example();
    const dashboard = createDashboardContext();
    let title = 'Before';
    let read!: () => MarkFrame | undefined;
    const binding = bindChartContext(dashboard, {
      viewId: 'sales', adapter: highchartsAdapter(chart, addEvent, () => ({ ...description, title })),
      marks: () => ({ attach(reader) { read = reader; return () => {}; } }),
    });
    expect(read()?.marks[0]).toMatchObject({ measure: 4 });
    title = 'After';
    const redraw = events.get('render')!;
    vi.spyOn(plot.xAxis, 'getExtremes').mockImplementationOnce(() => { throw Error('axis'); });
    expect(redraw).toThrow('axis');
    expect(dashboard.read()).toMatchObject({ charts: [], omittedCharts: 1 });
    expect(read()).toBeUndefined();
    redraw();
    expect(dashboard.read().charts[0]?.title).toBe('After');
    expect(read()?.marks[0]).toMatchObject({ measure: 4 });
    binding.dispose();
  });

  it('keeps a redraw triggered inside an axis or element read and retires the outer reader', () => {
    const { plot, chart, events, addEvent, description } = example();
    const commit = vi.fn<ContextSink['commit']>();
    const stop = highchartsAdapter(chart, addEvent, () => description)({
      commit, dispose: vi.fn(), invalidate: vi.fn(),
    });
    const redraw = events.get('render')!;
    const nestedAxis = () => { redraw(); return { min: 0, max: 50 }; };
    const axis = vi.spyOn(plot.xAxis, 'getExtremes');
    axis.mockImplementationOnce(nestedAxis);
    redraw();
    expect(commit).toHaveBeenCalledTimes(2);
    axis.mockImplementationOnce(nestedAxis);
    expect(commit.mock.calls[1]![1]!()).toBeUndefined();
    expect(commit).toHaveBeenCalledTimes(3);
    vi.spyOn(chart.container, 'getBoundingClientRect').mockImplementationOnce(() => {
      redraw();
      return new DOMRect();
    });
    redraw();
    expect(commit).toHaveBeenCalledTimes(4);
    expect(commit.mock.calls[3]![1]!()?.marks[0]).toMatchObject({ measure: 4 });
    stop();
  });

  it.each(['render', 'destroy'])('removes any listeners if subscribing to %s fails', failed => {
    const { chart, events, addEvent, description } = example();
    const sink = { commit: vi.fn(), invalidate: vi.fn(), dispose: vi.fn() };
    const adapter = highchartsAdapter(chart, (target, name, listener) => {
      if (name === failed) throw Error('subscribe');
      return addEvent(target, name, listener);
    }, () => description);
    expect(() => adapter(sink)).toThrow('subscribe');
    expect(events.size).toBe(0);
    expect(sink.commit).not.toHaveBeenCalled();
    expect(sink.dispose).toHaveBeenCalledOnce();
  });
});
