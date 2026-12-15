// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import type { MarkFrame, MarkScreen } from '../../contract/locate.js';
import { mapRenderer } from '../../contract/renderers.js';
import { VizMap, type GeoFeatureCollection, type RegionDatum } from '../VizMap.js';
import { mount } from '../positions/fixtures.coverage.helpers.js';

afterEach(cleanup);

const ring = (x: number) => [[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]] as const;
const geo: GeoFeatureCollection = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { name: 'A' }, geometry: { type: 'MultiPolygon', coordinates: [[ring(0)], [ring(2)]] } },
  { type: 'Feature', properties: { name: 'B' }, geometry: { type: 'Polygon', coordinates: [ring(4)] } },
] };

function draw(data: readonly RegionDatum[]) {
  const context = createDashboardContext();
  let read: () => MarkFrame | undefined;
  const screen: MarkScreen = { attach(fn) { read = fn; return () => {}; } };
  const renderMap = (rows: readonly RegionDatum[]) => (
    <DashboardContextProvider context={context}>
      <VizMap geo={geo} regionField="site" data={rows} screen={screen} valueKind="metric" valueLabel="days" />
    </DashboardContextProvider>
  );
  const { container, rerender } = render(renderMap(data));
  return {
    label: (name: string) => container.querySelector(`[data-region="${name}"]`)!.getAttribute('aria-label'),
    frame: () => read()!, chart: () => context.read().charts[0]!, container,
    update: (rows: readonly RegionDatum[]) => rerender(renderMap(rows)),
  };
}

it('uses one committed measure per MultiPolygon and one scale across matched rows only', () => {
  const { container, chart, frame } = draw([{ region: 'A', value: 4 }, { region: 'B', value: 8 }, { region: 'C', value: 999 }]);
  const path = container.querySelector('[data-region="A"]')!;
  expect(path.getAttribute('d')!.match(/M/g)).toHaveLength(2);
  expect(path.getAttribute('fill')).toBe('var(--vzf-seq-3)');
  expect(container.querySelector('[data-region="B"]')!.getAttribute('fill')).toBe('var(--vzf-seq-5)');
  expect(container.querySelector('.vzf-map-legend')!.textContent).toContain('8 days');
  expect(container.querySelector('svg')!.getAttribute('aria-label')).toContain('1 unmatched');
  expect(chart()).toMatchObject({ marks: 2, omitted: 1, channels: { color: { domain: [0, 8] } },
    details: { valueKind: 'metric', unmatched: 1, measured: 2, duplicates: 0 } });
  expect(frame()).toMatchObject({ omitted: 1, marks: [{ element: path, measure: 4 }, { label: 'B', measure: 8 }] });
});

it('distinguishes zero from missing in a metric, including the all-zero legend and a later empty selection', () => {
  const { container, label, frame, chart, update } = draw([{ region: 'A', value: 0 }]);
  expect(label('A')).toBe('A · 0 days');
  expect(label('B')).toBe('B · no measurement');
  expect(container.querySelector('[data-region="A"]')!.getAttribute('fill')).toBe('var(--vzf-seq-1)');
  expect(container.querySelectorAll('.vzf-map-swatch')).toHaveLength(1);
  expect(container.querySelector('.vzf-map-note')!.textContent).toBe('0 days');
  expect(frame()).toMatchObject({ omitted: 0, marks: [{ label: 'A', measure: 0 }] });
  expect(chart().details?.measured).toBe(1);
  update([]);
  expect(label('A')).toBe('A · no measurement');
  expect(container.querySelector('.vzf-map-note')!.textContent).toBe('no measurements');
  expect(frame().marks).toEqual([]);
  expect(chart().details?.measured).toBe(0);
});

it('never paints an arbitrary winner for duplicate rows, then recovers on a unique update', () => {
  const { container, label, frame, chart, update } = draw([{ region: 'A', value: 4 }, { region: 'A', value: 8 }]);
  expect(label('A')).toBe('A · duplicate measurements');
  expect(container.querySelector('.vzf-map-note')!.textContent).toBe('no unambiguous values');
  expect(container.querySelector('svg')!.getAttribute('aria-label')).toContain('duplicate region keys');
  expect(chart()).toMatchObject({ omitted: 2, details: { duplicates: 2, ambiguous: true } });
  expect(frame().marks).toBe('ambiguous');
  update([{ region: 'A', value: 4 }]);
  expect(label('A')).toBe('A · 4 days');
  expect(frame()).toMatchObject({ marks: [{ measure: 4 }] });
});

it('forwards the metric through the public renderer without converting a blank cell to zero', () => {
  const view = mount(mapRenderer({ geo, valueKind: 'metric' }));
  try {
    view.draw([{ region: 'A', value: 0 }, { region: 'B', value: null }]);
    expect(view.el.querySelector('[data-region="A"]')!.getAttribute('aria-label')).toBe('A · 0 units');
    expect(view.el.querySelector('[data-region="B"]')!.getAttribute('aria-label')).toBe('B · no measurement');
  } finally { view.close(); }
});
