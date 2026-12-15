import { expect, it, vi } from 'vitest';
import {
  applyDashboardUpdate, bindChartContext, createDashboardContext, expectDashboardCharts, setDashboardPosition,
  type BoundDescription, type MarkFrame, type MarkScreen,
} from './index.js';

const view = {
  kind: 'bar', title: 'Orders by region', marks: 1, omitted: 0,
  channels: { x: { field: 'region' }, y: { field: 'orders', domain: [0, 50] } },
} as const;
const element = {} as Element;
const frame: MarkFrame = {
  element, omitted: 0, marks: [{ key: 'east', label: 'East', measure: 19, outline: 'none', element }],
};

function capture() {
  let read!: () => MarkFrame | undefined;
  const detach = vi.fn(), changed = vi.fn();
  const screen: MarkScreen = { attach(reader) { read = reader; return detach; }, changed };
  return { marks: () => screen, read: () => read(), detach, changed };
}

it('reconstructs a single changed chart in place and starts fresh on a dataset change', async () => {
  const context = createDashboardContext();
  const notify = vi.fn();
  context.subscribe(notify);
  const release = expectDashboardCharts(context, ['a', 'b']);
  expect(context.read().omittedCharts).toBe(2);
  const a = bindChartContext(context, { viewId: 'a' });
  const b = bindChartContext(context, { viewId: 'b' });
  setDashboardPosition(context, { cursor: 3, dataVersion: 'one' });
  a.commit(view);
  b.commit(view);
  await Promise.resolve();
  const base = context.read();
  const received = applyDashboardUpdate(undefined, context.forTurn());
  expect(received).toEqual(base);
  a.commit(view);
  await Promise.resolve();
  expect(notify).toHaveBeenCalledTimes(1);
  expect(context.read()).toBe(base);
  expect(context.forTurn(base)).toMatchObject({ kind: 'delta', changed: [] });
  a.invalidate();
  expect(context.read().omittedCharts).toBe(1);
  a.commit({ ...view, marks: 2 });
  setDashboardPosition(context, { cursor: 4, dataVersion: 'one' });
  const diff = context.forTurn(base);
  expect(diff).toMatchObject({ kind: 'delta', changed: [{ index: 0, chart: { marks: 2 } }] });
  expect(applyDashboardUpdate(received, JSON.parse(JSON.stringify(diff)))).toEqual(context.read());
  setDashboardPosition(context, { dataVersion: 'two' });
  expect(context.forTurn(base).kind).toBe('full');
  a.dispose();
  expect(context.read().omittedCharts).toBe(1);
  release();
  expect(context.read().omittedCharts).toBe(0);
  b.dispose();
});

it('owns the address and respects the dashboard disclosure settings even for a custom renderer', () => {
  const context = createDashboardContext({ includeValues: false, includeHover: false });
  const marks = vi.fn(capture().marks);
  const chart = bindChartContext(context, { viewId: 'approved', marks });
  const host = { ...view, kind: 'custom' as const, viewId: 'other', details: { private: 9 },
    hover: { hovered: new Set(['one']) } };
  chart.commit(host, () => frame);
  expect(context.read().charts[0]!.viewId).toBe('approved');
  expect(JSON.stringify(context.read())).not.toMatch(/private|domain|hovered|other/);
  chart.commit({ ...view, details: { quantity: 12345 } });
  expect(context.read().charts[0]!.details).toBeUndefined();
  expect(marks).not.toHaveBeenCalled();
  expect(() => bindChartContext(context, { viewId: '' })).toThrow(/viewId/);
});

it('withholds a pending, duplicate, failed or mismatched frame', () => {
  const context = createDashboardContext();
  const port = capture();
  const a = bindChartContext(context, { viewId: 'a', marks: port.marks });
  expect(port.read()).toBeUndefined();
  a.commit(view);
  expect(port.read()).toBeUndefined();
  a.commit(view, () => frame);
  expect(port.read()).toBe(frame);
  const other = bindChartContext(context, { viewId: 'a' });
  expect(port.read()).toBeUndefined();
  other.commit(view);
  expect(context.read().omittedCharts).toBe(2);
  other.dispose();
  expect(port.read()).toBe(frame);
  for (const f of [undefined, { ...frame, marks: [] }, { ...frame, omitted: 1 }]) {
    a.commit(view, () => f);
    expect(port.read()).toBeUndefined();
  }
  const ambiguous = { ...frame, marks: 'ambiguous' as const };
  a.commit(view, () => ambiguous);
  expect(port.read()).toBe(ambiguous);
  const minimal: BoundDescription = { kind: 'custom', channels: {} };
  a.commit(minimal, () => frame);
  expect(port.read()).toBe(frame);
  a.commit({ ...view, unavailable: 'no chart' }, () => frame);
  expect(port.read()).toBeUndefined();
  a.commit(view, () => { a.invalidate(); return frame; });
  expect(port.read()).toBeUndefined();
  a.commit(view, () => {
    bindChartContext(context, { viewId: 'a' });
    return frame;
  });
  expect(port.read()).toBeUndefined();
  expect(port.changed).toHaveBeenCalled();
  a.dispose();
  a.dispose();
  a.commit(view, () => frame);
  a.invalidate();
  expect(port.read()).toBeUndefined();
  expect(port.detach).toHaveBeenCalledTimes(1);
  expect(context.read().charts).toEqual([]);
});

it('cannot overwrite a new commit or resurrect old evidence after a failed metadata read', () => {
  const context = createDashboardContext();
  const a = bindChartContext(context, { viewId: 'a' });
  const broken = { ...view, get title(): string { throw new Error('read'); } };
  a.commit(view);
  expect(() => a.commit(broken)).toThrow('read');
  expect(context.read().omittedCharts).toBe(1);
  a.commit({ ...view, get title() { a.commit(view); return 'obsolete'; } });
  expect(context.read().charts[0]?.title).toBe(view.title);
  expect(() => a.commit({ ...view, get title(): string { a.commit(view); throw new Error('old'); } })).toThrow('old');
  expect(context.read().charts[0]?.title).toBe(view.title);
});

it('cleans up failed connections, synchronous destruction and normal teardown', () => {
  const context = createDashboardContext();
  const port = capture(), stop = vi.fn();
  expect(() => bindChartContext(context, { viewId: 'a', marks: port.marks,
    adapter(sink) { sink.commit(view); throw new Error('setup'); },
  })).toThrow('setup');
  expect(port.detach).toHaveBeenCalledOnce();
  expect(context.read().omittedCharts).toBe(0);
  const a = bindChartContext(context, { viewId: 'a', adapter(sink) { sink.dispose(); return stop; } });
  a.dispose();
  expect(stop).toHaveBeenCalledOnce();
  const b = bindChartContext(context, { viewId: 'b', adapter: () => stop });
  b.dispose();
  expect(stop).toHaveBeenCalledTimes(2);
});

it('rejects rows supplied instead of counts by untyped renderers', () => {
  const context = createDashboardContext({ includeValues: false });
  const sink = bindChartContext(context, { viewId: 'items' });
  for (const invalid of [{ marks: [{ private: 1 }] }, { omitted: {} }, { marks: Infinity }, { omitted: -1 }]) {
    sink.commit(view);
    expect(() => sink.commit({ ...view, ...invalid } as BoundDescription)).toThrow(/counts/);
    expect(context.read().omittedCharts).toBe(1);
  }
});
