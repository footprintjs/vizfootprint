// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { ChartFinding, RecordedFinding } from 'vizfootprint/session';
import { VizScatter } from '../charts/VizScatter.js';
import { evenSlices } from '../charts/markLayers/index.js';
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
  ['shared bar domain with an empty slot', <VizBar data={bars} domain={{ categories: ['A', 'B', 'C'] }} field="region"/>, mark('region', 'C'), 0],
  ['missing group on the second band', <VizBar data={[{ ...bars[0]!, group: 'X' }, { ...bars[1]!, group: 'Y' }]} field="region" groupField="group"/>, mark('group', 'Y'), 1],
  ['histogram known row', <VizHistogram data={bins} field="price"/>, ids, 1],
  ['histogram unknown field', <VizHistogram data={bins} field="price"/>, mark('absent', 4), 0],
  ['standalone scatter raw coordinates', <VizScatter data={[{ id: 'a', x: 4, y: 7 }]} xField="at" yField="score"/>, mark('score', 7), 1],
  ['bin interior', <VizHistogram data={bins} field="price"/>, mark('price', 4), 1],
  ['right-open bin boundary', <VizHistogram data={bins} field="price"/>, mark('price', 5), 1],
  ['grouped bins', <VizHistogram data={bins.flatMap(b => ['X', 'Y'].map(group => ({ ...b, group })))} field="price" groupField="g"/>, mark('price', 10), 2],
  ['line observation under a mean', <VizLine data={line} dateField="day" valueField="count"/>, mark('count', 4), 1],
  ['line mean with no such observation', <VizLine data={line} dateField="day" valueField="count"/>, mark('count', 6), 0],
  ['line input with missing contribution', <VizLine data={[...line, { at: 1, value: NaN }]} dateField="day" valueField="count"/>, mark('count', 4), 1],
  ['line ids', <VizLine data={line} dateField="day" valueField="count"/>, ids, 1],
  ['numeric line x', <VizLine data={line} dateField="day" valueField="count"/>, mark('day', 1), 1],
  ['band line typed and untyped slots', <VizLine data={[{ category: '1', cell: 1, value: 2 }, { category: 'Two', value: 2 }]} dateField="day"/>, mark('day', 1), 1],
  ['date line x', <VizLine data={[{ date: '2020-02-01', value: 7 }]} dateField="day"/>, mark('day', '2020-02-01'), 1],
  ['split line typed and named series', <VizLine data={[{ at: 1, value: 3, series: '1', seriesValue: 1 }, { at: 2, value: 3, series: 'Other' }]} encoding={{ color: 'group' }}/>, mark('group', 1), 1],
  ['unbound line field', <VizLine data={line}/>, mark('absent', 1), 0],
  ['line partial paint', <VizLine data={line} dateField="day" draw={{ slices: evenSlices({ whole: 1, size: 1 }) }}/>, mark('day', 2), 0],
  ['zero and ambiguous heat cells', <VizHeatmap data={[{ ...bins[0]!, y: '1', yCell: 1 }, { ...bins[1]!, y: '1', yCell: '1' }, { ...bins[0]!, y: 'B', count: 0 }]} xField="price" yField="region"/>, mark('region', 1), 0],
  ['heatmap buckets', <VizHeatmap data={bins.map(b => ({ ...b, y: 'A' }))} xField="price" yField="region"/>, mark('region', 'A'), 2],
  ['heatmap bucket interior', <VizHeatmap data={bins.map(b => ({ ...b, y: 'A' }))} xField="price" yField="region"/>, mark('price', 2), 1],
  ['box plot', <VizBoxPlot data={[box]} xField="region" yField="amount"/>, mark('region', 'A'), 1],
  ['network', <VizNetwork nodes={[{ id: 'r', x: 1, y: 2 }, { id: 's', x: 2, y: 4 }]} edges={[]} keyField="id"/>, ids, 1],
  ['map', <VizMap geo={geo} coordinates="planar" regionField="region" data={[{ region: 'A', value: 4 }]}/>, mark('region', 'A'), 1],
  ['off-map geometry', <VizMap geo={{ ...geo, features: [{ ...geo.features[0], geometry: {type:'Polygon', coordinates:[]} }] }} coordinates="planar" regionField="region" data={[{region:'A',value:4}]}/>, mark('region', 'A'), 0],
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
