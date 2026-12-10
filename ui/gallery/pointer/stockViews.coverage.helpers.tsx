import type { ReactElement } from 'react';
import type { LocatePort } from '../../src/contract/locate.js';
import type { ViewOnScreen } from '../../src/pointer/placementOf.js';
import { VizScatter } from '../../src/charts/VizScatter.js';
import { VizLine } from '../../src/charts/VizLine.js';
import { VizBar } from '../../src/charts/VizBar.js';
import { VizHistogram } from '../../src/charts/VizHistogram.js';
import { VizHeatmap } from '../../src/charts/VizHeatmap.js';
import { VizBoxPlot } from '../../src/charts/VizBoxPlot.js';
import { VizTable } from '../../src/charts/VizTable.js';
import { VizMap, type GeoFeature } from '../../src/charts/VizMap.js';
import { VizNetwork } from '../../src/charts/VizNetwork.js';
export type Described = Omit<ViewOnScreen, 'locate' | 'element'>;
interface Case { readonly kind: string; readonly chart: (locate?: LocatePort) => ReactElement; readonly view: Described }

const square = (name: string): GeoFeature => ({ type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] } });
const box = (category: string) => ({ category, q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, outliers: [], count: 5 });

export const CASES: readonly Case[] = [
  {
    kind: 'scatter', view: { shows: { x: 'price', y: 'rating' }, colorField: 'team' },
    chart: (locate) => <VizScatter {...(locate && { locate })} xField="price" yField="rating" colorField="team" data={[{ id: 'a', x: 1, y: 2, category: 'red', rowIds: ['a'] }, { id: 'b', x: 2, y: 3, category: 'blue', rowIds: ['b'] }]} />
  },
  {
    kind: 'line', view: { shows: { x: 'week', y: 'sales' }, colorField: 'team' },
    chart: (locate) => <VizLine {...(locate && { locate })} dateField="week" valueField="sales" encoding={{ color: 'team' }} data={[{ at: 1, value: 2, series: 'red', rowIds: ['a'] }, { at: 2, value: 3, series: 'red', rowIds: ['b'] }, { at: 1, value: 1, series: 'blue' }, { at: 2, value: 4, series: 'blue' }]} />
  },
  {
    kind: 'bar', view: { shows: { x: 'team' }, bands: ['x'] },
    chart: (locate) => <VizBar {...(locate && { locate })} field="team" data={[{ category: 'red', count: 2, rowIds: ['a'] }, { category: 'blue', count: 3, rowIds: ['b'] }]} />
  },
  {
    kind: 'histogram', view: { shows: { x: 'price' } },
    chart: (locate) => <VizHistogram {...(locate && { locate })} field="price" data={[{ x0: 0, x1: 1, count: 2, rowIds: ['a'] }, { x0: 1, x1: 2, count: 3, rowIds: ['b'] }]} />
  },
  {
    kind: 'heatmap', view: { shows: { x: 'price', y: 'team' }, bands: ['y'] },
    chart: (locate) => <VizHeatmap {...(locate && { locate })} xField="price" yField="team" data={[{ x0: 0, x1: 1, y: 'red', count: 2 }]} />
  },
  {
    kind: 'box plot', view: { shows: { x: 'team', y: 'price' }, bands: ['x'] },
    chart: (locate) => <VizBoxPlot {...(locate && { locate })} xField="team" yField="price" data={[box('red'), box('blue')]} />
  },
  {
    kind: 'table', view: { shows: {}, rowField: 'id', headers: ['id', 'name'] },
    chart: (locate) => <VizTable {...(locate && { locate })} data={[{ id: 'a', name: 'x' }, { id: 'b', name: 'y' }]} columns={['id', 'name']} />
  },
  {
    kind: 'map', view: { shows: {}, categoryField: 'state' },
    chart: (locate) => <VizMap {...(locate && { locate })} geo={{ type: 'FeatureCollection', features: [square('Ohio')] }} coordinates="planar" regionField="state" data={[]} />
  },
  {
    kind: 'network', view: { shows: {}, rowField: 'id' },
    chart: (locate) => <VizNetwork {...(locate && { locate })} nodes={[{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 1, y: 1 }]} edges={[]} keyField="id" />
  },
];
