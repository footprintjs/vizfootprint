// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizBar } from '../charts/VizBar.js';
import { VizFrame, type VizFrameLayer, type VizFrameProps } from '../charts/VizFrame.js';
import { createDashboardContext, DashboardContextProvider } from './index.js';

afterEach(cleanup);

const line: VizFrameLayer = { layerId: 'trend', kind: 'line', ownY: true, render: () => <span>trend</span> };
const count: VizFrameLayer = {
  layerId: 'counts', kind: 'bar',
  render: ({ width, height, domain }) => <VizBar viewId="visits~counts" field="site" data={[{ category: 'A', count: 3 }]}
    width={width} height={height} domain={domain} axes={false} />,
};
const measure = { scale: 'quantitative', field: 'time', label: 'Time' } as const;

function mount(props: VizFrameProps) {
  const ctx = createDashboardContext();
  const display = (next: VizFrameProps) => <DashboardContextProvider context={ctx}><VizFrame {...next} /></DashboardContextProvider>;
  const { container, rerender } = render(display(props));
  const charts = () => ctx.read().charts;
  return { container, update: (next: VizFrameProps) => rerender(display(next)), charts, frame: () => charts().find(c => c.kind === 'frame')! };
}

describe('the frame owns only its shared guide', () => {
  it('keeps frame and layer addresses separate and matches the drawn bands and count ceiling', () => {
    const { frame, charts, update, container } = mount({
      viewId: 'visits', ariaLabel: 'Visits', layers: [count],
      x: { scale: 'categorical', field: 'site', label: 'Site' }, y: { scale: 'quantitative' },
      domain: { categories: ['A', 'B'], y: [2, 9] },
    });
    expect(frame()).toMatchObject({
      viewId: 'visits', title: 'Visits', details: { layers: 1, guide: 'merged' },
      channels: { x: { field: 'site', label: 'Site', scale: 'categorical', domain: ['A', 'B'] }, y: { domain: [0, 9] } },
    });
    expect(charts()).toContainEqual(expect.objectContaining({ viewId: 'visits~counts', kind: 'bar', marks: 1 }));
    expect(container.querySelectorAll('.vzf-frame-guide')).toHaveLength(1);
    update({ layers: [line], x: measure, guide: 'per-layer' });
    expect(container.querySelectorAll('.vzf-frame-guide')).toHaveLength(0);
    expect(charts()).toHaveLength(1);
    expect(frame()).toMatchObject({ viewId: 'frame', channels: {}, details: { guide: 'per-layer' } });
    update({ layers: [line, { ...line, layerId: 'other' }], x: measure, guide: 'per-layer' });
    expect(frame()).toMatchObject({ channels: { x: { field: 'time' } }, details: { layers: 2 } });
    expect(frame().channels.x?.domain).toBeUndefined();
  });

  it('reports the effective log span, and withholds a span that cannot produce ticks', () => {
    const { frame, update } = mount({
      layers: [line], x: measure, domain: { x: [10, 10], transform: { x: 'log' } },
    });
    expect(frame().channels.x).toMatchObject({ scale: 'log', domain: [1, 100] });
    for (const x of [[NaN, 8], [0, Infinity]] as const) {
      update({ layers: [line], x: measure, domain: { x } });
      expect(frame().channels.x?.domain).toBeUndefined();
    }
  });

  it('keeps the complete axis title when a narrower guide shortens the visible label', () => {
    const x = { ...measure, label: 'Elapsed time since the first observation', declared: true };
    const props = { x, layers: [line] };
    const { frame, update, container } = mount({ ...props, width: 720 });
    expect(container.querySelector('[data-field="time"] title')).toBeNull();
    expect(frame().channels.x?.label).toBe(x.label);
    update({ ...props, width: 170 });
    expect(container.querySelector('[data-field="time"] title')?.textContent).toBe(x.label);
    expect(frame().channels.x?.label).toBe(x.label);
  });

  it('does not report available layers after an unknown margin or ambiguous target replaces a valid frame', () => {
    const { frame, charts, update, container } = mount({ layers: [count] });
    expect(charts()).toHaveLength(2);
    update({ layers: [{ ...line, kind: 'unsupported' }] });
    expect(container.textContent).toContain('no margin');
    expect(charts()).toHaveLength(1);
    expect(frame().unavailable).toMatch(/margin/);
    update({
      layers: [line, { ...line, layerId: 'other' }], guide: 'per-layer',
      domain: { yTarget: { label: 'Limit', value: 5 } },
    });
    expect(frame().unavailable).toMatch(/independent y scale/);
    expect(frame().unavailable).toBe(container.textContent);
    expect(frame().actions).toEqual([]);
  });

  it('withdraws the frame for a date-order refusal, then recovers when it fits', () => {
    const props = { layers: [line], dateOrderNotes: [{ full: 'The text and time order differ.', short: 'Order differs.' }] };
    const { frame, container, update } = mount({ ...props, height: 38 });
    expect(container.textContent).toContain('Enlarge this chart');
    expect(frame().unavailable).toMatch(/date-order/);
    update({ ...props, height: 320 });
    expect(frame().unavailable).toBeUndefined();
    expect(container.textContent).toContain('trend');
  });
});
