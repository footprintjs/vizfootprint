// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MarkFrame } from '../contract/locate.js';
import type { BoundDescription, ContextSink } from './types.js';
import { echartsAdapter, type EChartsScatter } from './echarts.js';

const ns = 'http://www.w3.org/2000/svg';
const box = (left: number, top: number, width: number, height: number) => new DOMRect(left, top, width, height);
afterEach(() => document.body.replaceChildren());

function setup(disposed = false) {
  const host = document.body.appendChild(document.createElement('div'));
  const svg = host.appendChild(document.createElementNS(ns, 'svg'));
  const matrix = { a: 2, d: 1.5, e: 17, f: 90, b: 0, c: 0 };
  svg.getScreenCTM = () => matrix as DOMMatrix;
  svg.getBoundingClientRect = () => box(17, 90, 300, 200);
  function shape(x: number, y: number, width = 14, height = 14) {
    const node = svg.appendChild(document.createElementNS(ns, 'path'));
    node.getBoundingClientRect = () => box(matrix.e + matrix.a * (x - width / 2), matrix.f + matrix.d * (y - height / 2),
      matrix.a * width, matrix.d * height);
    return node;
  }
  shape(99, 60, 40, 1);
  shape(99, 60, 14, 1);
  const b = shape(72, 50);
  const a = shape(30, 60.0004);
  const points = [
    { x: 'A' as string | number, key: 'a', label: 'East', measure: 40, outline: 'selected' as const, extra: 'private' },
    { x: 72, key: 'b', label: 'West', measure: 50 },
  ];
  const description = { kind: 'scatter' as const, channels: { y: { unit: 'ms' } }, omitted: undefined as number | undefined };
  const state = { disposed, symbol: 'circle', symbolSize: 14 as number | string, inside: true };
  const events = new Map<string, () => void>();
  const chart: EChartsScatter = {
    getDom: () => host,
    getVisual: (_, name) => state[name],
    isDisposed: () => state.disposed,
    convertToPixel: vi.fn((_, [x, y]) => [x === 'A' ? 30 : Number(x), 100 - y]),
    containPixel: vi.fn(() => state.inside),
    on: (name, fn) => events.set(name, fn),
    off: (name, fn) => { expect(events.get(name)).toBe(fn); events.delete(name); },
  };
  const snapshot = vi.fn(() => ({ description, points }));
  const reads: (() => MarkFrame | undefined)[] = [];
  const commit = vi.fn((_description: BoundDescription, read?: () => MarkFrame | undefined) => { reads.push(read!); });
  const sink: ContextSink = { commit, invalidate: vi.fn(), dispose: vi.fn() };
  const stop = echartsAdapter(chart, snapshot)(sink);
  return { host, svg, shape, matrix, a, b, points, description, state, events, chart, snapshot,
    reads, sink, commit, stop, rendered: events.get('rendered')!, finish: events.get('finished')! };
}

describe('ECharts SVG scatter adapter', () => {
  it('uses each projected pair and its exact scaled SVG dot, independent of DOM order', () => {
    const { svg, a, b, reads, chart, commit } = setup();
    expect(commit.mock.calls[0]![0]).toEqual({ kind: 'scatter', channels: { y: { unit: 'ms' } }, marks: 2, omitted: 0 });
    expect(chart.convertToPixel).toHaveBeenNthCalledWith(1, { seriesIndex: 0 }, ['A', 40]);
    expect(chart.containPixel).toHaveBeenNthCalledWith(2, { seriesIndex: 0 }, [72, 50]);
    expect(reads[0]!()).toEqual({ element: svg, omitted: 0, marks: [
      { element: a, key: 'a', label: 'East', measure: 40, outline: 'selected', plain: true },
      { element: b, key: 'b', label: 'West', measure: 50, outline: 'none', plain: true },
    ] });
  });

  it('reads a point’s number with its plain digits, unless the host says it is an amount', () => {
    const { points, finish, reads } = setup();
    Object.assign(points[0]!, { plain: false });
    finish();
    expect(reads.at(-1)!()!.marks).toMatchObject([{ key: 'a' }, { key: 'b', plain: true }]);
    expect(reads.at(-1)!()!.marks[0]).not.toHaveProperty('plain');
  });

  it('hands on that a point’s number is a mean, so it is read out rounded', () => {
    const { points, finish, reads } = setup();
    expect(reads[0]!()!.marks[0]).not.toHaveProperty('mean');
    Object.assign(points[0]!, { mean: true });
    finish();
    expect(reads.at(-1)!()!.marks).toMatchObject([{ key: 'a', measure: 40, mean: true }, { key: 'b' }]);
    expect(reads.at(-1)!()!.marks[1]).not.toHaveProperty('mean');
  });

  it('retires old reads at the first rendered frame and publishes only on finish', () => {
    const { rendered, finish, reads, sink, points, a, shape, description } = setup();
    rendered();
    expect(sink.invalidate).toHaveBeenCalledOnce();
    expect(reads[0]!()).toBeUndefined();
    points[0]!.measure = 30;
    a.remove();
    const next = shape(30, 70);
    description.omitted = 2;
    finish();
    expect(reads[0]!()).toBeUndefined();
    expect(reads[1]!()).toMatchObject({ omitted: 2, marks: [{ element: next, measure: 30 }, { measure: 50 }] });
  });

  it('refuses a changed identity, metadata, outline, omission or set before the next finish', () => {
    const { points, description, b, a, shape, reads, finish } = setup();
    for (const update of [
      () => points[0]!.key = 'next',
      () => points[1]!.label = 'Other',
      () => Object.assign(points[1]!, { outline: 'excluded' }),
      () => description.omitted = 1,
      () => { a.remove(); shape(30, 60); },
      () => { b.remove(); points.pop(); },
    ]) {
      update();
      expect(reads.at(-1)!()).toBeUndefined();
      finish();
      expect(reads.at(-1)!()).toBeDefined();
    }
  });

  it('refuses changed measures even if a redraw reuses the very same graphics and centers', () => {
    const { chart, points, reads } = setup();
    points[1]!.measure = 80;
    chart.convertToPixel = (_, [x]) => x === 'A' ? [30, 60] : [72, 50];
    expect(reads[0]!()).toBeUndefined();
  });

  it('does not guess clipped, missing, coincident or multiply addressed dots', () => {
    const { chart, b, points, reads, state, finish, sink } = setup();
    state.inside = false;
    expect(reads[0]!()).toBeUndefined();
    state.inside = true;
    points[1]!.x = 72.1;
    finish();
    points[1]!.x = 72;
    points[1]!.key = 'a';
    finish();
    points[1]!.key = 'b';
    points[1]!.label = 'East';
    finish();
    points[1]!.label = 'West';
    chart.convertToPixel = () => [30, 60];
    finish();
    b.getBoundingClientRect = () => box(63, 169.5, 28, 21);
    finish();
    b.remove();
    finish();
    expect(sink.invalidate).toHaveBeenCalledTimes(6);
    expect(reads).toHaveLength(1);
  });

  it('fails closed for invalid values, vendor projections, symbols and chart declarations', () => {
    const { state, description, points, chart, reads, finish, snapshot, sink } = setup();
    function refuse(update: () => void, restore: () => void) {
      update();
      finish();
      expect(reads).toHaveLength(1);
      restore();
    }
    refuse(() => Object.assign(description, { kind: 'bar' }), () => description.kind = 'scatter');
    for (const bad of [-1, 0.5]) refuse(() => description.omitted = bad, () => description.omitted = 0);
    refuse(() => points[0]!.key = '', () => points[0]!.key = 'a');
    refuse(() => points[1]!.x = NaN, () => points[1]!.x = 72);
    refuse(() => points[1]!.measure = Infinity, () => points[1]!.measure = 50);
    for (const size of ['14', 0]) refuse(() => state.symbolSize = size, () => state.symbolSize = 14);
    refuse(() => state.symbol = 'square', () => state.symbol = 'circle');
    const convert = chart.convertToPixel;
    for (const pixel of [[2], [NaN, 60]]) refuse(() => chart.convertToPixel = () => pixel, () => chart.convertToPixel = convert);
    snapshot.mockImplementationOnce(() => { throw Error('private data'); });
    finish();
    expect(sink.invalidate).toHaveBeenCalledTimes(12);
    finish();
    expect(reads[1]!()).toBeDefined();
  });

  it('withholds transparent projected targets on reads and redraws, retaining visible strokes', () => {
    const { a, reads, finish, sink } = setup();
    for (const fill of ['transparent', 'rgba(0, 0, 0, 0)']) {
      a.style.fill = fill;
      expect(reads.at(-1)!()).toBeUndefined();
      finish();
      a.style.fill = 'blue';
      finish();
    }
    expect(sink.invalidate).toHaveBeenCalledTimes(2);
    a.style.fill = 'none';
    a.style.stroke = 'blue';
    expect(reads.at(-1)!()?.marks).toHaveLength(2);
    a.style.stroke = 'rgba(255, 255, 255, 0)';
    expect(reads.at(-1)!()).toBeUndefined();
  });

  it('requires one visible SVG with a usable axis-aligned transform and drawn dots', () => {
    const { host, svg, a, matrix, reads, finish } = setup();
    for (const key of ['a', 'b', 'c', 'd'] as const) {
      const original = matrix[key];
      matrix[key] = original ? 0 : 1;
      finish();
      matrix[key] = original;
    }
    const transform = svg.getScreenCTM;
    svg.getScreenCTM = () => null;
    finish();
    svg.getScreenCTM = transform;
    const extra = host.appendChild(document.createElementNS(ns, 'svg'));
    finish();
    extra.remove();
    a.style.fill = 'none';
    finish();
    a.style.fill = 'blue';
    a.style.fillOpacity = '0';
    finish();
    a.style.fillOpacity = '1';
    a.checkVisibility = () => false;
    finish();
    host.remove();
    finish();
    svg.remove();
    finish();
    expect(reads).toHaveLength(1);
  });

  it('bounds points before projecting and SVG graphics before measuring', () => {
    const { points, chart, svg, a, reads, finish } = setup();
    vi.mocked(chart.convertToPixel).mockClear();
    points.length = 513;
    finish();
    points.length = 2;
    for (let i = 0; i < 2048; i++) svg.appendChild(document.createElementNS(ns, 'path'));
    const layout = vi.spyOn(a, 'getBoundingClientRect');
    finish();
    expect(layout).not.toHaveBeenCalled();
    expect(chart.convertToPixel).not.toHaveBeenCalled();
    expect(reads).toHaveLength(1);
  });

  it('cannot revive a read or commit superseded during a host projection', () => {
    const { snapshot, reads, sink, rendered, finish, description, points } = setup();
    const supersede = () => { rendered(); return { description, points }; };
    snapshot.mockImplementationOnce(supersede);
    expect(reads[0]!()).toBeUndefined();
    snapshot.mockImplementationOnce(supersede);
    finish();
    expect(reads).toHaveLength(1);
    expect(sink.invalidate).toHaveBeenCalledTimes(2);
  });

  it('unbinds exact listeners once and ignores late events', () => {
    const { stop, rendered, finish, events, reads, sink } = setup();
    stop();
    stop();
    rendered();
    finish();
    expect(events.size).toBe(0);
    expect(reads[0]!()).toBeUndefined();
    expect(sink.invalidate).not.toHaveBeenCalled();
    expect(sink.dispose).toHaveBeenCalledOnce();
  });

  it('disconnects both listeners if the first commit fails and never evaluates extra host fields', () => {
    const { chart, snapshot, description, events, stop } = setup();
    stop();
    const extra = vi.fn(() => 'private');
    Object.defineProperty(description, 'extra', { get: extra, enumerable: true });
    const sink = { commit() { throw Error('mount failed'); }, invalidate: vi.fn(), dispose: vi.fn() };
    expect(() => echartsAdapter(chart, snapshot)(sink)).toThrow('mount failed');
    expect(events.size).toBe(0);
    expect(sink.dispose).toHaveBeenCalledOnce();
    expect(extra).not.toHaveBeenCalled();
  });

  it('rejects disposed charts at mount and retires when ECharts clears its own root on disposal', async () => {
    const dead = setup(true);
    expect(dead.sink.dispose).toHaveBeenCalledOnce();
    expect(dead.events.size).toBe(0);
    dead.stop();
    const { state, host, reads, finish, sink, stop } = setup();
    host.appendChild(document.createElement('span'));
    await Promise.resolve();
    expect(sink.dispose).not.toHaveBeenCalled();
    state.disposed = true;
    expect(reads[0]!()).toBeUndefined();
    finish();
    host.replaceChildren();
    await Promise.resolve();
    expect(sink.dispose).toHaveBeenCalledOnce();
    stop();
  });
});
