// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createGeometryIndex } from 'vizfootprint/interaction';
import { createDashboardContext, DashboardContextProvider, applyDashboardUpdate } from '../../chartContext/index.js';
import { createVizDashboardAssistant } from '../../pointer/screenAssistant.js';
import { applyMeasurementUpdate } from '../../pointer/screenMeasurements.js';
import { XYPlot, type XYPlotProps, type XYQuery } from '../index.js';
import { samples } from './model.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const data = [
  { id: 'private-1', minute: 0, estimate: 50, low: 15, high: 90 },
  { id: 2, minute: 1, estimate: 60, low: 30, high: 70 },
  { id: '2', minute: 2, estimate: 55, low: 20, high: 75 },
];
const props: XYPlotProps = {
  id: 'latency', title: 'Latency', data, keyField: 'id', x: 'minute', y: 'estimate', unit: 'ms',
  width: 268, height: 176, domain: { x: [0, 4], y: [0, 100] },
  ribbon: { low: 'low', high: 'high', label: '95% interval' }, guide: { label: 'Target', value: 60 },
};
const edgeIndex = () => {
  const current: { query: XYQuery | null } = { query: null };
  return { current, edges: { createIndex: createGeometryIndex, bind: (fn: XYQuery | null) => { current.query = fn; } } };
};

it('moves the actual boundary, hit area and permitted screen facts together even at fixed extents', async () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 8, 8));
  const ctx = createDashboardContext();
  const hidden = createDashboardContext({ includeValues: false });
  const agent = createVizDashboardAssistant(ctx, {
    charts: [{ viewId: props.id, field: props.y, title: props.title, unit: props.unit }],
    scope: () => 'conversation', revision: () => 'screen',
  });
  const { current, edges } = edgeIndex();
  const screen = vi.fn(agent.marks);
  const draw = (context: typeof ctx, high: number, width = props.width) => <DashboardContextProvider context={context}>
    <XYPlot {...props} data={[data[0]!, { ...data[1], high }, data[2]!]} edges={edges} screen={screen}
      selectedKey="private-1" width={width} />
  </DashboardContextProvider>;
  const app = render(draw(hidden, 70));
  expect(app.container.innerHTML).not.toContain('private-');
  expect(screen).not.toHaveBeenCalled();
  const summary = hidden.read().charts[0]!;
  expect(summary.details).toBeUndefined();
  expect(summary.channels.y?.domain).toBeUndefined();
  expect(JSON.stringify(summary)).not.toContain('private-');
  app.rerender(draw(ctx, 70));
  expect(screen).toHaveBeenCalledWith(props.id);
  const first = await agent.prepareWithMeasurements();
  const original = applyDashboardUpdate(undefined, first.packet)!;
  expect(original.charts[0]).toMatchObject({
    marks: 3, omitted: 0, details: { lowest: 15, highest: 90, selectedX: 0, revision: 0, guide: 'Target', target: 60 },
    channels: { x: { domain: [0, 4] }, y: { field: 'estimate', domain: [0, 100] }, low: { field: 'low' }, high: { field: 'high' } },
  });
  const before = applyMeasurementUpdate(undefined, first.measurements)!;
  expect(before.marks[0]).toMatchObject({ outline: 'selected', measure: 50 });
  expect(before.marks[1]!.label).toContain('30 to 70 ms');
  expect(JSON.stringify([before, original])).not.toContain('private-');
  const old = current.query!;
  const hit = { x: 104, y: 58 };
  expect(old(hit)).toEqual([]);
  expect(old({ x: 79, y: 77 }).map(h => h.kind)).toEqual(['ribbon', 'line']);
  const path = () => app.container.querySelector('[data-vzf-xy="ribbon"]')!.getAttribute('d');
  expect(path()).toBe('M54,42L104,62L104,102L54,117Z');
  first.acknowledge();
  app.rerender(draw(ctx, 80));
  expect(path()).toBe('M54,42L104,52L104,102L54,117Z');
  expect(old({ x: 79, y: 77 })).toEqual([]);
  expect(app.getByRole('img', { name: '95% interval at 1 to 2 · 30 to 80 ms, then 20 to 75 ms' })).toBeTruthy();
  expect(Object.isFrozen(current.query!(hit)[0])).toBe(true);
  expect(Object.isFrozen(current.query!(hit)[0]!.keys)).toBe(true);
  expect(current.query!(hit)).toEqual([
    { kind: 'ribbon', keys: ['private-1', 2] }, { kind: 'ribbon', keys: [2, '2'] },
  ]);
  expect(first.current()).toBe(false);
  const second = await agent.prepareWithMeasurements(true);
  expect(applyDashboardUpdate(original, second.packet)).toEqual(ctx.read());
  expect(ctx.read().charts[0]!.details).toMatchObject({ lowest: 15, highest: 90, revision: 1 });
  expect(applyMeasurementUpdate(before, second.measurements)!.marks[1]!.label).toContain('30 to 80 ms');
  app.rerender(draw(ctx, 80));
  expect(ctx.read().charts[0]!.details?.revision).toBe(1);
  app.rerender(draw(ctx, 80, 170));
  expect(app.getByRole('status').textContent).toContain('Not enough room');
  expect(current.query).toBeNull();
  expect(second.current()).toBe(false);
  expect(() => agent.prepare()).toThrow('View unavailable');
  agent.dispose();
});

it('names both axes and the guide, keeps typed point controls separate from native fill and stroke hits', () => {
  const onHit = vi.fn(), onSelect = vi.fn();
  const ctx = createDashboardContext();
  const view = (selectedKey: XYPlotProps['selectedKey']) => <DashboardContextProvider context={ctx}>
    <XYPlot {...props} onHit={onHit} onSelect={onSelect} selectedKey={selectedKey} />
  </DashboardContextProvider>;
  const app = render(view(null));
  expect(ctx.read().charts[0]!.actions).toEqual(['select', 'inspect']);
  expect(app.getByRole('group').getAttribute('aria-label')).toBe('Latency · minute · estimate ms · 95% interval · Target 60 ms');
  expect(app.container.querySelectorAll('.vzf-axis-part')).toHaveLength(2);
  const line = app.getByRole('button', { name: 'Line from 0 to 1 · 50 to 60 ms' });
  const band = app.getByRole('button', { name: '95% interval at 1 to 2 · 30 to 70 ms, then 20 to 75 ms' });
  expect(line.getAttribute('pointer-events')).toBe('stroke');
  expect(line.getAttribute('d')).toBe('M54,82L104,72');
  expect(band.getAttribute('pointer-events')).toBe('fill');
  expect(app.container.querySelector('line[stroke-dasharray]')?.getAttribute('y1')).toBe('72');
  fireEvent.click(line);
  fireEvent.keyDown(band, { key: 'Enter' });
  expect(onSelect).not.toHaveBeenCalled();
  expect(onHit.mock.calls.map(([arg]) => arg)).toEqual([
    { kind: 'line', keys: ['private-1', 2] }, { kind: 'ribbon', keys: [2, '2'] },
  ]);
  const point = () => app.getByRole('button', { name: 'minute 1 · 95% interval 30 to 70 ms · estimate 60 ms' });
  fireEvent.keyDown(point(), { key: ' ' });
  expect(onSelect).toHaveBeenCalledWith(2);
  expect(onHit).toHaveBeenLastCalledWith({ kind: 'point', keys: [2] });
  app.rerender(view(2));
  expect(point().getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(point());
  expect(onSelect).toHaveBeenLastCalledWith(null);
  fireEvent.click(app.getByRole('button', { name: /minute 2/ }));
  expect(onSelect).toHaveBeenLastCalledWith('2');
});

it('draws a custom marker inside the same target and lets the host observe without selecting', () => {
  const glyph = vi.fn(() => <path d="M0,-4L4,4L-4,4Z"/>);
  const onHit = vi.fn(), onSelect = vi.fn();
  const app = render(<XYPlot {...props} glyph={glyph} onHit={onHit} />);
  const point = app.getByRole('button', { name: /minute 1/ });
  expect(glyph).toHaveBeenCalledWith({ x: 1, y: 60, low: 30, high: 70, selected: false });
  expect(point.getAttribute('aria-pressed')).toBeNull();
  expect(point.getAttribute('transform')).toBe('translate(104 72)');
  fireEvent.click(point.querySelector('path')!);
  expect(onHit).toHaveBeenCalledWith({ kind: 'point', keys: [2] });
  app.rerender(<XYPlot {...props} onSelect={onSelect} />);
  fireEvent.click(app.getByRole('button', { name: /minute 0/ }));
  expect(onSelect).toHaveBeenCalledWith('private-1');
});

it('leaves no ink or indexed edge over missing, inverted, invalid and excluded intervals', () => {
  const { edges, current } = edgeIndex();
  const app = render(<XYPlot {...props} edges={edges} />);
  const first = data[0]!, mid = data[1]!, last = data[2]!;
  const bad = [
    { high: null }, { high: Infinity }, { low: -1 }, { high: 101 }, { low: 61 }, { high: 59 },
    { minute: 5 }, { minute: null }, { estimate: NaN }, { id: '' }, { get low() { throw new Error('no'); } },
  ];
  for (const missing of bad) {
    const gap = Object.defineProperties({ ...mid }, Object.getOwnPropertyDescriptors(missing));
    app.rerender(<XYPlot {...props} edges={edges} data={[first, gap, last]} />);
    expect(app.getByRole('group').getAttribute('aria-label')).toContain('1 omitted');
    expect(app.container.querySelectorAll('[data-vzf-xy="point"]')).toHaveLength(2);
    expect(app.container.querySelectorAll('[data-vzf-xy="line"]')).toHaveLength(0);
    expect(current.query!({ x: 104, y: 82 })).toEqual([]);
    expect(current.query!({ x: 54, y: 62 })).toEqual([{ kind: 'ribbon', keys: ['private-1'] }]);
  }
  app.rerender(<XYPlot {...props} data={data.map(r => ({ ...r, low: r.estimate, high: r.estimate }))} />);
  expect(app.container.querySelectorAll('[data-vzf-xy="line"]')).toHaveLength(2);
  expect(app.container.querySelectorAll('[data-vzf-xy="ribbon"]')).toHaveLength(0);
  app.rerender(<XYPlot {...props} guide={undefined} data={[]} />);
  expect(app.getByRole('group').getAttribute('aria-label')).toContain('No observations');
  app.rerender(<XYPlot {...props} height={100} />);
  expect(app.getByRole('status')).toBeTruthy();
});

it('fits the guide and interval extents, including a singleton and an empty chart', () => {
  const auto = { ...props, domain: undefined, guide: undefined };
  expect(samples({ ...auto, data: [] })).toMatchObject({ xDomain: [0, 1], yDomain: [0, 1] });
  expect(samples({ ...auto, data: data.slice(0, 1) })).toMatchObject({ xDomain: [0, 1], yDomain: [15, 90] });
  expect(samples({ ...auto, data: [{ ...data[1], minute: -2 }] }).xDomain).toEqual([-2, 0]);
  expect(samples({ ...auto, data: [data[1]!] }).xDomain).toEqual([0, 1]);
  expect(samples({ ...auto, guide: { label: 'target', value: 100 } })).toMatchObject({ xDomain: [0, 2], yDomain: [15, 100] });
  expect(samples({ ...auto, guide: { label: 'target', value: -10 } }).yDomain).toEqual([-10, 90]);
});

it('refuses ambiguous point identity, unsorted observations and invalid declarations', () => {
  const bad = (delta: Partial<XYPlotProps>) => () => samples({ ...props, ...delta });
  expect(bad({ id: 'a'.repeat(161) })).toThrow('valid plot ID');
  expect(bad({ title: '' })).toThrow('valid plot ID');
  expect(bad({ domain: { y: [1, 1] } })).toThrow('increasing bounds');
  expect(bad({ domain: { x: [0, Infinity] } })).toThrow('increasing bounds');
  expect(bad({ domain: { y: [NaN, 4] } })).toThrow('increasing bounds');
  expect(bad({ guide: { label: '', value: 50 } })).toThrow('guide');
  expect(bad({ guide: { label: 'A', value: 110 } })).toThrow('guide');
  expect(bad({ data: [data[0]!, data[0]!] })).toThrow('unique key');
  expect(bad({ data: [data[1]!, data[0]!] })).toThrow('increasing x');
  expect(bad({ data: [data[1]!, { ...data[1], id: 'x' }] })).toThrow('increasing x');
});
