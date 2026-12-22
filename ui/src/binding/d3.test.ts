// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_SCREEN_ROWS, type ScreenMark } from '../contract/locate.js';
import type { ContextSink } from './types.js';
import { d3Adapter, type D3Options, type D3Selection } from './d3.js';

const ns = 'http://www.w3.org/2000/svg';
const channels = { x: { field: 'city' }, y: { field: 'sales', unit: 'USD' } };
function visible<K extends keyof SVGElementTagNameMap>(name: K) {
  const node = document.createElementNS(ns, name);
  node.getBoundingClientRect = () => new DOMRect(0, 0, 10, 20);
  return node;
}

function item(index: number, node: Element) {
  return { node, data: { key: 'private' + index, label: 'City ' + index, measure: 5,
    selected: false, clipped: false, raw: 'source data' } };
}
type Row = ReturnType<typeof item>['data'];
function example(kind: D3Options<Row>['kind'] = 'bar') {
  const root = visible('svg');
  const tag = kind === 'bar' ? 'rect' : 'circle';
  const a = item(1, visible(tag)), b = item(2, visible(tag));
  root.append(a.node, b.node);
  document.body.append(root);
  const items = [a, b];
  // Model only selection.each: repeated calls see the bound datum on each current node.
  const selection: D3Selection<Row> = {
    each(visit) { for (const { node, data } of items) visit.call(node, data); },
  };
  const mark = vi.fn((d: Row) => d.clipped ? undefined : { ...d, outline: d.selected ? 'selected' as const : undefined });
  const adapter = d3Adapter<Row>({ kind, channels, title: 'Sales', mark });
  const sink = { commit: vi.fn<ContextSink['commit']>(), invalidate: vi.fn(), dispose: vi.fn() };
  const detach = adapter(sink);
  const last = () => sink.commit.mock.lastCall![1]!;
  return { root, a, b, items, selection, adapter, sink, detach, last, mark };
}

afterEach(() => document.body.replaceChildren());

describe('D3 selection binding', () => {
  it.each(['bar', 'line', 'scatter'] as const)('uses only the selected SVG %s marks and explicitly projected fields', kind => {
    const { root, a, b, selection, adapter, sink, last } = example(kind);
    const group = visible('g');
    group.append(a.node, b.node);
    root.append(group, visible('circle'), visible('rect'));
    b.data.selected = true;
    const written = kind === 'scatter' ? { plain: true } : {};
    adapter.begin()(group, selection);
    expect(sink.commit.mock.lastCall![0]).toEqual({ kind, title: 'Sales', channels, marks: 2, omitted: 0 });
    expect(last()()).toEqual({ element: group, omitted: 0, marks: [
      { key: 'private1', element: a.node, label: 'City 1', measure: 5, outline: 'none', ...written },
      { key: 'private2', element: b.node, label: 'City 2', measure: 5, outline: 'selected', ...written },
    ] });
    // the datum has the last word: an amount on a scatter, a year on a bar
    Object.assign(a.data, { plain: kind !== 'scatter' });
    expect((last()()!.marks[0] as ScreenMark).plain).toBe(kind === 'scatter' ? undefined : true);
    // and it alone knows whether the number is a mean the host worked out
    expect(last()()!.marks[0]).not.toHaveProperty('mean');
    Object.assign(a.data, { mean: true });
    adapter.begin()(group, selection);
    expect((last()()!.marks as ScreenMark[]).map(mark => mark.mean)).toEqual([true, undefined]);
  });

  it('takes the nodes of a network as circles and as boxes, and nothing else', () => {
    const { root, a, b, selection, adapter, sink, last } = example('network');
    const box = visible('rect');
    b.node.replaceWith(box);
    b.node = box;
    adapter.begin()(root, selection, { omitted: 1 });
    expect(sink.commit.mock.lastCall![0]).toEqual({ kind: 'network', title: 'Sales', channels, marks: 2, omitted: 1 });
    expect(last()()).toEqual({ element: root, omitted: 1, marks: [
      { key: 'private1', element: a.node, label: 'City 1', measure: 5, outline: 'none' },
      { key: 'private2', element: box, label: 'City 2', measure: 5, outline: 'none' },
    ] });
    const line = visible('path');
    a.node.replaceWith(line);
    a.node = line;
    adapter.begin()(root, selection);
    expect(sink.commit).toHaveBeenCalledTimes(1);
  });

  it('combines explicit omissions with filtered rows, refreshes axes and permits a settled empty join', () => {
    const { root, items, a, selection, adapter, sink, last } = example();
    a.data.clipped = true;
    const axes = { y: { field: 'visits' } };
    const next = { title: 'Visits', channels: axes, omitted: 2, details: { source: 'private' } };
    adapter.begin()(root, selection, next);
    expect(sink.commit.mock.lastCall![0]).toEqual({ kind: 'bar', title: 'Visits', channels: axes, marks: 1, omitted: 3 });
    const read = last();
    expect(read()).toMatchObject({ omitted: 3, marks: [{ label: 'City 2' }] });
    a.data.clipped = false;
    expect(read()).toBeUndefined();
    items.length = 0;
    root.replaceChildren();
    adapter.begin()(root, selection);
    expect(sink.commit.mock.lastCall![0]).toEqual({ kind: 'bar', title: 'Sales', channels, marks: 0, omitted: 0 });
    expect(last()()).toEqual({ element: root, marks: [], omitted: 0 });
  });

  it('retires the old reader before a join and ignores late, repeated and interrupted transition completions', () => {
    const { adapter, root, selection, sink, last, mark } = example();
    adapter.begin()(root, selection);
    const old = last();
    const late = adapter.begin();
    expect(old()).toBeUndefined();
    const current = adapter.begin();
    expect(sink.invalidate).toHaveBeenCalledTimes(3);
    expect(sink.commit).toHaveBeenCalledTimes(1);
    current(root, selection);
    current(root, selection);
    late(root, selection);
    expect(mark).toHaveBeenCalledTimes(4);
    expect(sink.commit).toHaveBeenCalledTimes(2);
    const read = last();
    expect(read()).toBeDefined();
    adapter.begin(); // interrupted: no completion
    expect(read()).toBeUndefined();
  });

  it('detaches the owner, ignores stale cleanups and never lends another mount its readers', () => {
    const { adapter, root, selection, sink, last, detach } = example();
    expect(() => adapter(sink)).toThrow(/already mounted/);
    adapter.begin()(root, selection);
    const old = last();
    detach();
    expect(old()).toBeUndefined();
    const unbound = adapter.begin();
    const stop = adapter(sink);
    unbound(root, selection);
    const pending = adapter.begin();
    stop();
    adapter(sink);
    detach();
    pending(root, selection);
    expect(sink.dispose).toHaveBeenCalledTimes(2);
    expect(sink.commit).toHaveBeenCalledTimes(1);
    adapter.begin()(root, selection);
    expect(last()()).toBeDefined();
  });

  it('rejects stale bound data, a replaced element and a changed selection length', () => {
    const { root, a, b, items, selection, adapter, last } = example();
    adapter.begin()(root, selection);
    const read = last();
    const original = a.data;
    for (const change of [{ key: 'new' }, { label: 'other' }, { measure: 6 }, { selected: true }]) {
      a.data = { ...original, ...change };
      expect(read()).toBeUndefined();
    }
    a.data = original;
    expect(read()).toBeDefined();
    items.pop();
    expect(read()).toBeUndefined();
    items.push(b);
    const replacement = visible('rect');
    a.node.replaceWith(replacement);
    expect(read()).toBeUndefined();
    a.node = replacement;
    expect(read()).toBeUndefined();
    adapter.begin()(root, selection);
    expect(last()()!.marks[0]).toMatchObject({ element: replacement });
  });

  it('withholds invalid counts and malformed, repeated, hidden or foreign subjects', () => {
    const { root, a, b, selection, adapter, sink } = example();
    const draw = () => adapter.begin()(root, selection);
    for (const kind of ['custom', 'toString']) expect(() => d3Adapter({ kind: kind as 'bar', channels, mark: () => undefined })).toThrow(/kind/);
    for (const bad of [null, document.createElement('svg'), visible('path'), visible('svg')])
      adapter.begin()(bad as SVGSVGElement | null, selection);
    for (const omitted of [-1, 1.5]) adapter.begin()(root, selection, { omitted });
    a.data.clipped = true;
    adapter.begin()(root, selection, { omitted: Number.MAX_SAFE_INTEGER });
    a.data.clipped = false;
    const initial = a.data;
    for (const change of [{ key: '' }, { key: b.data.key }, { label: b.data.label }, { measure: NaN }]) {
      a.data = { ...initial, ...change };
      draw();
    }
    a.data = initial;
    const hidden = visible('rect');
    hidden.checkVisibility = () => false;
    const wrong = visible('circle'), html = document.createElement('rect');
    root.append(hidden, wrong, html);
    for (a.node of [b.node, html, wrong, visible('rect'), hidden]) draw();
    expect(sink.commit).not.toHaveBeenCalled();
  });

  it('refuses transparent hit targets both at the initial join and when rereading a drawn mark', () => {
    const { root, a, selection, adapter, sink, last } = example();
    a.node.setAttribute('fill', 'transparent');
    adapter.begin()(root, selection);
    expect(sink.commit).not.toHaveBeenCalled();
    a.node.setAttribute('stroke', 'blue');
    adapter.begin()(root, selection);
    expect(last()()!.marks).toHaveLength(2);
    a.node.setAttribute('stroke-opacity', '0');
    expect(last()()).toBeUndefined();
  });

  it('bounds even omitted rows and admits a join exactly at the row limit', () => {
    const { root, items, a, selection, adapter, mark, sink } = example();
    a.data.clipped = true;
    items.splice(0, 2, ...Array(MAX_SCREEN_ROWS + 1).fill(a));
    adapter.begin()(root, selection);
    expect(mark).toHaveBeenCalledTimes(MAX_SCREEN_ROWS);
    expect(sink.commit).not.toHaveBeenCalled();
    items.pop();
    adapter.begin()(root, selection);
    expect(sink.commit.mock.lastCall![0]).toMatchObject({ marks: 0, omitted: MAX_SCREEN_ROWS });
  });

  it('stops visiting rows if a host callback supersedes the draw, including at the last mark', () => {
    const { root, items, selection, adapter, mark, sink } = example();
    mark.mockImplementationOnce(() => { adapter.begin(); return undefined; });
    adapter.begin()(root, selection);
    expect(mark).toHaveBeenCalledTimes(1);
    items.length = 1;
    mark.mockImplementationOnce(() => { adapter.begin(); return undefined; });
    adapter.begin()(root, selection);
    expect(sink.commit).not.toHaveBeenCalled();
  });

  it('withholds partial reads and exception text when mapping or layout fails', () => {
    const { root, selection, adapter, mark, sink, last } = example();
    adapter.begin()(root, selection);
    const read = last();
    mark.mockImplementationOnce(d => ({ ...d, outline: undefined }));
    mark.mockImplementationOnce(() => { throw Error('private row'); });
    expect(read()).toBeUndefined();
    root.getBoundingClientRect = () => { throw Error('private layout'); };
    expect(read()).toBeUndefined();
    adapter.begin()(root, selection);
    expect(sink.commit).toHaveBeenCalledTimes(1);
  });
});
