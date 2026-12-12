// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { layerAddress } from 'vizfootprint/def';
import { layeredRenderer } from '../contract/renderers.js';
import { cases, open, point } from './boundUpdates.coverage.helpers.js';
import { createDashboardContext } from './index.js';

it('each separately mounted stock renderer replaces exactly its own description on a changed turn', () => {
  const ctx = createDashboardContext();
  const views = cases.map(c => open(c.renderer, c.kind, ctx));
  try {
    views.forEach((v, i) => v.draw(cases[i]!.before));
    expect(ctx.read().charts.map(c => c.kind)).toEqual(cases.map(c => c.kind));
    views.forEach((view, index) => {
      const { kind, after, channel, fields } = cases[index]!;
      const prior = ctx.read();
      view.draw(after);
      const next = ctx.read();
      const chart = next.charts[index]!;
      expect(chart).toMatchObject({ viewId: kind, kind, marks: kind === 'table' ? 2 : 1 });
      expect(chart.channels[channel]?.field).toBe(fields[1]);
      expect(prior.charts[index]?.channels[channel]?.field).toBe(fields[0]);
      expect(prior.charts[index]?.marks).toBe(1);
      expect(ctx.forTurn(prior)).toEqual({ kind: 'delta', base: prior.revision, revision: next.revision,
        cursor: undefined, changed: [{ index, chart }] });
      view.draw(after);
      expect(ctx.read()).toBe(next);
    });
  } finally {
    views.forEach(v => v.close());
  }
  expect(ctx.read().charts).toEqual([]);
});

it('separates the addresses of a frame and two identical kinds of marks when only the second layer changes', () => {
  const east = layerAddress('sales', 'east'), west = layerAddress('sales', 'west');
  const ctx = createDashboardContext({ metadata: {
    sales: { title: 'Both' }, [east]: { title: 'East only' }, [west]: { title: 'West only' },
  } });
  const view = open(layeredRenderer({ layers: { east: { kind: 'point' }, west: { kind: 'point' } } }),
    'sales', ctx, ['east', 'west']);
  const draw = (y: string) => view.draw({
    rows: [], encodings: {},
    layers: [
      { layerId: 'east', rows: [point], table: 'e', encodings: { x: 'x', y: 'cost' } },
      { layerId: 'west', rows: [point], table: 'w', encodings: { x: 'x', y } },
    ],
    frame: {
      x: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 5] },
      y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 5] },
    },
  });
  try {
    draw('cost');
    expect(view.el.querySelectorAll('circle.vzf-dot')).toHaveLength(2);
    const first = ctx.read();
    expect(first.charts.map(c => c.viewId).sort()).toEqual(['sales', east, west]);
    const prior = first.charts.find(c => c.viewId === west)!;
    expect(prior).toMatchObject({ title: 'West only', channels: { y: { field: 'cost' } } });
    draw('speed');
    const next = ctx.read();
    expect(next.charts.find(c => c.viewId === east)).toMatchObject({ title: 'East only', channels: { y: { field: 'cost' } } });
    expect(next.charts.find(c => c.viewId === west)).toMatchObject({ title: 'West only', channels: { y: { field: 'speed' } } });
    expect(next.charts.find(c => c.viewId === 'sales')).toMatchObject({ title: 'Both', kind: 'frame' });
    expect(prior.channels.y?.field).toBe('cost');
  } finally {
    view.close();
  }
  expect(ctx.read().charts).toEqual([]);
});

it.each(cases.filter(c => ['bar', 'scatter', 'line', 'boxplot', 'histogram'].includes(c.kind)))(
  'reads the current field at the full address of a $kind layer and retires its description with its picture',
  ({ kind, before, after, channel, fields }) => {
    const ctx = createDashboardContext();
    const adapter = kind === 'scatter' ? 'point' : kind;
    const view = open(layeredRenderer({ layers: { marks: { kind: adapter } } }), 'panel', ctx, ['marks']);
    const address = layerAddress('panel', 'marks');
    const draw = (data: typeof before) => view.draw({
      rows: [], encodings: {}, layers: [{ layerId: 'marks', table: 'sample', ...data }],
    });
    try {
      draw(before);
      const first = ctx.read();
      expect(first.charts).toContainEqual(expect.objectContaining({ viewId: 'panel', kind: 'frame' }));
      const layer = first.charts.find(c => c.kind === kind);
      expect(layer).toMatchObject({ viewId: address, marks: 1 });
      draw(after);
      expect(ctx.read().charts).toHaveLength(2);
      expect(ctx.read().charts.find(c => c.viewId === address)?.channels[channel]?.field).toBe(fields[1]);
      expect(layer?.channels[channel]?.field).toBe(fields[0]);
      view.draw({ rows: [], encodings: {}, layers: [] });
      expect(view.el.querySelector('[role=status]')?.textContent).toContain('no layers');
      expect(ctx.read().charts.some(c => c.viewId === address)).toBe(false);
      draw(before);
      expect(ctx.read().charts.find(c => c.viewId === address)?.channels[channel]?.field).toBe(fields[0]);
    } finally {
      view.close();
    }
    expect(ctx.read().charts).toEqual([]);
  },
);
