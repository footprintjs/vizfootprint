/**
 * WHAT A MARK MEASURES, IN WORDS: the names, tooltips and legends that carry an amount and its unit take both
 * from the one helper (`./amount.ts`). Each chart is drawn to markup, and only what a person reads or hears is
 * compared: its names, titles and texts, never a coordinate.
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { overview } from '../accessibility/describe.js';
import { VizCandlestick } from '../candlestick/index.js';
import { VizBoxPlot } from '../charts/VizBoxPlot.js';
import { VizHeatmap } from '../charts/VizHeatmap.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { VizMap, type GeoFeatureCollection } from '../charts/VizMap.js';
import { VizNetwork } from '../charts/VizNetwork.js';
import { VizTable } from '../charts/VizTable.js';
import { Dot, Layer, Plot } from '../compose/index.js';
import { selectionForView } from '../contract/selection.js';
import { Headline, IconArray } from '../infographic/index.js';

const said = (chart: ReactElement): string[] => [...renderToStaticMarkup(chart).matchAll(/aria-label="([^"]*)"|>([^<>]+)</g)].map(([, name, text]) => (name ?? text)!);

const North: GeoFeatureCollection = {
  type: 'FeatureCollection',
  features: [{ type: 'Feature', properties: { name: 'North' }, geometry: { type: 'Polygon', coordinates: [[[0, 6], [8, 6], [8, 10], [0, 10], [0, 6]]] } }],
};
const nodes = Array.from({ length: 1200 }, (_unused, i) => ({ id: `n${i}`, x: i, y: i % 7 }));
const edges = nodes.slice(1, 1101).map(({ id, x, y }) => ({ source: 'n0', target: id, sx: 0, sy: 0, tx: x, ty: y }));
const trips = Array.from({ length: 1201 }, (_unused, i) => ({ id: `t${i}`, city: i === 0 ? 'Reno' : 'Boise' }));
const figure = { id: 'share', label: 'On time', field: 'done', value: 3274, unit: 'flights', recordKey: 7 };

it.each<[what: string, chart: ReactElement, words: readonly string[]]>([
  ['a box: its name and its tooltip',
    <VizBoxPlot xField="city" yField="delay" countLabel="flights" data={[{ category: 'Reno', q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, outliers: [], count: 1200 }]} />,
    ['city Reno · 1,200 flights · median 2', 'Reno · 1,200 flights · box 1 – 3 · median 2 · click to select']],
  ['a candle: four prices and one unit',
    <VizCandlestick viewId="p" title="Price" unit="USD" width={400} height={230} domain={[0, 2000]} data={[{ period: 'Mon', open: 1200, high: 1400, low: 1100, close: 1300 }]} />,
    ['Mon · open 1,200, high 1,400, low 1,100, close 1,300 USD']],
  ['a candle in percent: the sign stands against the last price',
    <VizCandlestick viewId="p" title="Yield" unit="%" width={400} height={230} domain={[0, 10]} data={[{ period: 'Mon', open: 2, high: 4, low: 1, close: 3.5 }]} />,
    ['Mon · open 2, high 4, low 1, close 3.5%']],
  ['a network: its nodes and its links',
    <VizNetwork nodes={nodes} edges={edges} keyField="airport" />,
    ['node-link of 1,200 airport nodes and 1,100 links']],
  ['a heat map: a cell, its tooltip and the legend',
    <VizHeatmap xField="hour" yField="city" countLabel="flights" data={[{ x0: 0, x1: 6, y: 'Reno', count: 1200 }]} />,
    ['hour 0–6 and city Reno · 1,200 flights', '0–6 × Reno · 1,200 flights · click to select', '0 – 1,200 flights']],
  ['a region, its tooltip and the map’s legend',
    <VizMap geo={North} regionField="region" valueLabel="%" data={[{ region: 'North', value: 13.3 }]} />,
    ['North · 13.3%', 'North · 13.3% · click to select', '13.3%']],
  ['two groups in one bin',
    <VizHistogram field="delay" groupField="airline" countLabel="flights" data={[{ x0: 0, x1: 10, count: 1200, group: 'East' }, { x0: 0, x1: 10, count: 3400, group: 'West' }]} />,
    ['delay 0–10 (East: 1,200 flights, West: 3,400 flights)']],
  ['a composed mark, the value beside it, and the axis with its unit',
    <Plot id="p" keyField="id" title="Delayed" width={380} height={230} domain={[0, 2000]} data={[{ id: 'a', name: 'Reno', late: 1200 }]}>
      <Layer id="l" category="name" value="late" unit="%"><Dot /></Layer>
    </Plot>,
    ['Reno · 1,200%', '1,200', 'Delayed · 0 – 2000%']],
  ['the rows of a table that match',
    <VizTable data={trips} columns={['city']} selection={selectionForView([{ viewId: 'bar', field: 'city', kind: 'point', value: 'Boise' }], 'table')} />,
    ['1,200 of 1,201 rows match the current selection']],
  ['a figure of icons', <IconArray {...figure} total={3775} />, ['On time. 3,274 of 3,775 flights.']],
  ['a headline and what it is compared with',
    <Headline {...figure} comparison={{ label: 'last month', value: 2988, unit: 'flights' }} />,
    ['3,274 flights', 'Above last month (2,988 flights).']],
])('%s', (_what, chart, words) => {
  const heard = said(chart);
  for (const line of words) expect(heard).toContain(line);
});

it('an overview of an icon array says the same share', () => {
  expect(overview({ viewId: 'share', kind: 'custom', channels: { value: { unit: 'flights' } }, details: { glyph: 'array', total: 3775 }, selections: [] },
    [{ label: 'On time', measure: 3274, outline: 'none' }])).toContain('Icon array. 3,274 of 3,775 flights.');
});
