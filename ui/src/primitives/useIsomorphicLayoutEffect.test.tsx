// @vitest-environment node
/**
 * Drawn on a server (no `document` in this file's environment), a chart prints no warning: React 18 wrote about ten
 * "useLayoutEffect does nothing on the server" lines for each.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VizBar } from '../charts/VizBar.js';
import { VizBoxPlot } from '../charts/VizBoxPlot.js';
import { VizHeatmap } from '../charts/VizHeatmap.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { VizLine } from '../charts/VizLine.js';
import { VizMap } from '../charts/VizMap.js';
import { VizNetwork } from '../charts/VizNetwork.js';
import { VizScatter } from '../charts/VizScatter.js';
import { VizTable } from '../charts/VizTable.js';
import { Dot, Layer, Plot, Stem } from '../compose/index.js';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const OWNER = path.join('primitives', 'useIsomorphicLayoutEffect.ts');

const ring = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]] as const;
const CHARTS: Readonly<Record<string, ReactElement>> = {
  bar: <VizBar data={[{ category: 'a', count: 2 }]} />,
  line: <VizLine data={[{ date: '2026-01-01', value: 1 }, { date: '2026-01-02', value: 3 }]} />,
  scatter: <VizScatter data={[{ id: 'a', x: 1, y: 2 }]} />,
  histogram: <VizHistogram data={[{ x0: 0, x1: 10, count: 3 }]} />,
  'heat map': <VizHeatmap data={[{ x0: 0, x1: 10, y: 'a', count: 3 }]} />,
  'box plot': <VizBoxPlot data={[{ category: 'a', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, outliers: [], count: 4 }]} />,
  map: <VizMap geo={{ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'a' }, geometry: { type: 'Polygon', coordinates: [ring] } }] }} regionField="region" data={[{ region: 'a', value: 1 }]} />,
  network: <VizNetwork keyField="id" nodes={[{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 1, y: 1 }]} edges={[{ source: 'a', target: 'b', sx: 0, sy: 0, tx: 1, ty: 1 }]} />,
  table: <VizTable columns={['a']} data={[{ id: '1', a: 1 }]} />,
  'composed plot': (
    <Plot id="p" keyField="id" title="On time" width={380} height={230} domain={[0, 100]} data={[{ id: 'a', name: 'North', rate: 93 }]}>
      <Layer id="rates" category="name" value="rate" unit="%"><Stem /><Dot /></Layer>
    </Plot>
  ),
};

afterEach(() => vi.restoreAllMocks());

it.each(Object.keys(CHARTS))('a %s drawn on a server prints no warning', (kind) => {
  const warned = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(typeof document).toBe('undefined');
  expect(renderToStaticMarkup(CHARTS[kind]!)).toContain('vzf-');
  expect(warned.mock.calls).toEqual([]);
});

it('every layout effect of the package goes through the one owner', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name) && !/\.test\./.test(name));
  expect(files.length).toBeGreaterThan(100);
  expect(files.filter((name) => /\buseLayoutEffect\b/.test(readFileSync(path.join(SRC, name), 'utf8')))).toEqual([OWNER]);
});
