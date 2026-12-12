// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { lineRenderer } from '../contract/renderers.js';
import type { RenderState } from '../contract/types.js';
import { open } from './boundUpdates.coverage.helpers.js';
import { createDashboardContext } from './index.js';

it('reports the split field on a passive line and forgets it after the series are combined', () => {
  const ctx = createDashboardContext();
  const view = open(lineRenderer(), 'trend', ctx);
  const rows = [{ x: 1, y: 1, team: 'A', region: 'A' }, { x: 1, y: 3, team: 'B', region: 'B' }];
  const draw = (color?: string) => view.draw({ rows, encodings: { x: 'x', y: 'y', ...(color && { color }) } });
  try {
    draw('team');
    expect(view.el.querySelectorAll('.vzf-line-series')).toHaveLength(2);
    const first = ctx.read();
    expect(first.charts[0]?.channels.color?.field).toBe('team');
    expect(first.charts[0]?.actions).not.toContain('select');
    draw('region');
    expect(ctx.read().revision).toBeGreaterThan(first.revision);
    expect(ctx.read().charts[0]?.channels.color?.field).toBe('region');
    draw();
    expect(view.el.querySelectorAll('.vzf-line-series')).toHaveLength(1);
    expect(ctx.read().charts[0]?.channels.color).toBeUndefined();
  } finally {
    view.close();
  }
});

it('advertises hover and series selection only when a hidden singleton gains a visible path', () => {
  const ctx = createDashboardContext();
  const view = open(lineRenderer({ dots: 'none', selectSeries: true, legend: false }), 'trend', ctx);
  const draw = (rows: RenderState['rows']) => view.draw({ rows, encodings: { x: 'x', y: 'y', color: 'series' } });
  const first = { id: 'a', x: 1, y: 3, series: 'A' };
  try {
    draw([first]);
    expect(view.el.querySelector('.vzf-line-dot, .vzf-line-path, [data-vzf-series]')).toBeNull();
    expect(ctx.read().charts[0]?.actions).toContain('brush');
    expect.soft(ctx.read().charts[0]?.actions).not.toContain('hover');
    expect.soft(ctx.read().charts[0]?.actions).not.toContain('select');
    draw([first, { id: 'b', x: 2, y: 5, series: 'A' }]);
    expect(view.el.querySelector('[data-vzf-series] .vzf-line-path')).not.toBeNull();
    expect(ctx.read().charts[0]?.actions).toEqual(expect.arrayContaining(['hover', 'select']));
    draw([{ ...first, series: 1 }, { id: 'b', x: 2, y: 5, series: '1' }]);
    expect(view.el.querySelector('.vzf-line-path')).not.toBeNull();
    expect(view.el.querySelector('[data-vzf-series]')).toBeNull();
    expect(ctx.read().charts[0]?.actions).toContain('hover');
    expect(ctx.read().charts[0]?.actions).not.toContain('select');
  } finally {
    view.close();
  }
});

it('keeps a selectable legend entry even when the only marker is hidden', () => {
  const ctx = createDashboardContext();
  const view = open(lineRenderer({ dots: 'none', selectSeries: true, legend: ['A'] }), 'trend', ctx);
  try {
    view.draw({ rows: [{ id: 'a', x: 1, y: 3, series: 'A' }], encodings: { x: 'x', y: 'y', color: 'series' } });
    expect(view.el.querySelector('.vzf-line-dot, .vzf-line-path, [data-vzf-series]')).toBeNull();
    expect(view.el.querySelector('[aria-label="Select series A"]')).not.toBeNull();
    expect(ctx.read().charts[0]?.actions).toContain('select');
    expect(ctx.read().charts[0]?.actions).not.toContain('hover');
  } finally {
    view.close();
  }
});
