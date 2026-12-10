// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { ChartFinding, RecordedFinding } from 'vizfootprint/session';
import { VizBar } from '../charts/VizBar.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { VizHeatmap } from '../charts/VizHeatmap.js';
import { VizBoxPlot } from '../charts/VizBoxPlot.js';
import { VizLine } from '../charts/VizLine.js';
import { VizNetwork } from '../charts/VizNetwork.js';
import { VizMap } from '../charts/VizMap.js';
import { VizTable } from '../charts/VizTable.js';
import { ChartFindings } from './ChartFindings.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const mark = (field: string, value: string | number | boolean): ChartFinding => ({ kind: 'marks', field, value, label: 'Group' });
const ids: ChartFinding = { kind: 'marks', rowIds: ['r', 'absent'], label: 'Member' };
const bins = [{ x0: 0, x1: 5, count: 2, rowIds: ['r'] }, { x0: 5, x1: 10, count: 3 }];
const bars = [{ category: 'A', count: 2, rowIds: ['r'] }, { category: 'B', count: 3 }];
const box = { category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, outliers: [], count: 5 };
const geo = { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: { name: 'A' }, geometry: { type: 'Polygon' as const, coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] } }] } as const;
const line = [{ at: 1, value: 4, rowIds: ['r'] }, { at: 1, value: 8, rowIds: ['r'] }, { at: 2, value: 3 }];
const cases: [string, ReactElement, ChartFinding, number][] = [
  ['bar', <VizBar data={bars} field="region"/>, ids, 1],
  ['grouped bar', <VizBar data={[{ ...bars[0]!, group: 'X' }, { ...bars[0]!, group: 'Y' }]} field="region" groupField="group"/>, mark('region', 'A'), 2],
  ['bin interior', <VizHistogram data={bins} field="price"/>, mark('price', 4), 1],
  ['right-open bin boundary', <VizHistogram data={bins} field="price"/>, mark('price', 5), 1],
  ['grouped bins', <VizHistogram data={bins.flatMap(b => ['X', 'Y'].map(group => ({ ...b, group })))} field="price" groupField="g"/>, mark('price', 10), 2],
  ['line observation under a mean', <VizLine data={line} dateField="day" valueField="count"/>, mark('count', 4), 1],
  ['line mean with no such observation', <VizLine data={line} dateField="day" valueField="count"/>, mark('count', 6), 0],
  ['heatmap buckets', <VizHeatmap data={bins.map(b => ({ ...b, y: 'A' }))} xField="price" yField="region"/>, mark('region', 'A'), 2],
  ['heatmap bucket interior', <VizHeatmap data={bins.map(b => ({ ...b, y: 'A' }))} xField="price" yField="region"/>, mark('price', 2), 1],
  ['box plot', <VizBoxPlot data={[box]} xField="region" yField="amount"/>, mark('region', 'A'), 1],
  ['network', <VizNetwork nodes={[{ id: 'r', x: 1, y: 2 }, { id: 's', x: 2, y: 4 }]} edges={[]} keyField="id"/>, ids, 1],
  ['map', <VizMap geo={geo} coordinates="planar" regionField="region" data={[{ region: 'A', value: 4 }]}/>, mark('region', 'A'), 1],
  ['table without a value scale', <VizTable data={[{ id: 'r' }]} columns={['id']}/>, { kind: 'line', axis: 'y', field: 'id', at: 4, label: 'Target' }, 0],
];
it.each(cases)('%s places every matching mark or gives its note', (_name, chart, finding, count) => {
  vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockImplementation(function(this: SVGElement) {
    const [, , w, h] = (this.getAttribute('viewBox') ?? '0 0 640 400').split(' ').map(Number);
    return new DOMRect(0, 0, w, h);
  });
  const f: RecordedFinding = { ...finding, id: 'added', actor: 'agent' };
  const { container } = render(<ChartFindings findings={[f]}>{chart}</ChartFindings>);
  const group = container.querySelector('g[data-annotation-id="added"]')!;
  expect(group.querySelectorAll('rect,ellipse,line')).toHaveLength(count);
  expect(group.querySelector('text')?.textContent).toBe(count ? 'Agent · ' + f.label : undefined);
  expect(container.querySelector('li')!.textContent).toContain(count === 0 ? 'No placement' : 'rowIds' in f ? 'Some rows' : f.label);
});
