// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { locatePort, type LocateQuestion } from '../../contract/locate.js';
import { VizBar } from '../VizBar.js';
import { VizBoxPlot } from '../VizBoxPlot.js';
import { VizHeatmap } from '../VizHeatmap.js';
import { VizMap, type GeoFeature } from '../VizMap.js';

afterEach(cleanup);

// Give the SVG its own viewBox size in the layout-free DOM.
function lay(container: HTMLElement) {
  const svg = container.querySelector('svg')!;
  const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width, height }) as DOMRect;
}

const name = (category: string): LocateQuestion => ({ kind: 'mark', mark: { by: 'category', category } });
const covered = { found: false, reason: 'not-answered' };

it('uses the last painted map shape before and after warmup and rejects transformed geometry', () => {
  const square = (name: string, x: number, y: number): GeoFeature => ({
    type: 'Feature', properties: { name },
    geometry: { type: 'Polygon', coordinates: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]] },
  });
  const tiles = Array.from({ length: 144 }, (_, i) => square(String(i), i % 12, Math.floor(i / 12)));
  const features = [...tiles, square('over', 0, 0)];
  const port = locatePort();
  const draw = (features: GeoFeature[]) => <VizMap geo={{ type: 'FeatureCollection', features }}
    coordinates="planar" regionField="state" data={[]} locate={port} />;
  const view = render(draw(features));
  lay(view.container);
  for (let i = 0; i < 5; i++) {
    expect(port.locate(name('0'))).toMatchObject(covered);
    expect(port.locate(name('over')).found).toBe(true);
  }
  const layer = view.container.querySelector('[data-vzf-geography]')!;
  layer.setAttribute('transform', 'translate(1,0)');
  expect(port.locate(name('over'))).toMatchObject(covered);
  layer.removeAttribute('transform');
  view.rerender(draw([...features].reverse()));
  expect(port.locate(name('over'))).toMatchObject(covered);
  expect(port.locate(name('0')).found).toBe(true);
});

it('keeps the heatmap overlap rule and drops a removed covering cell', () => {
  const cells = Array.from({ length: 144 }, (_, i) => ({
    x0: i % 12 * 10, x1: i % 12 * 10 + 10, y: String(Math.floor(i / 12)), count: i,
  }));
  const cell = (x: [number, number]): LocateQuestion => ({ kind: 'mark', mark: { by: 'cell', x, y: '0' } });
  const port = locatePort();
  const view = render(<VizHeatmap data={[...cells, { x0: 4, x1: 6, y: '0', count: 9 }]} locate={port} />);
  lay(view.container);
  for (let i = 0; i < 5; i++) {
    expect(port.locate(cell([0, 10]))).toMatchObject(covered);
    expect(port.locate(cell([4, 6])).found).toBe(true);
  }
  view.rerender(<VizHeatmap data={cells} locate={port} />);
  expect(port.locate(cell([0, 10])).found).toBe(true);
  expect(port.locate(cell([4, 6])).found).toBe(false);
});

it('replaces overlapping box columns with their new hit targets after a resize', () => {
  const data = Array.from({ length: 150 }, (_, i) => ({
    category: String(i), q1: 4, median: 5, q3: 6, whiskerLo: 3, whiskerHi: 7, count: 5, outliers: [],
  }));
  const port = locatePort();
  const view = render(<VizBoxPlot data={data} locate={port} />);
  lay(view.container);
  for (let i = 0; i < 5; i++) expect(port.locate(name(String(i)))).toMatchObject(covered);
  expect(port.locate(name('149')).found).toBe(true);
  view.rerender(<VizBoxPlot data={data} width={1600} locate={port} />);
  lay(view.container);
  for (const d of data) expect(port.locate(name(d.category)).found).toBe(true);
});

it('follows the drawn bar order when the host reverses a large frame', () => {
  const data = Array.from({ length: 150 }, (_, i) => ({ category: String(i), count: i + 1 }));
  const port = locatePort();
  const draw = (categories: string[]) => <VizBar data={data} width={1600} domain={{ categories }} locate={port} />;
  const categories = data.map(d => d.category);
  const view = render(draw(categories));
  lay(view.container);
  const left = () => {
    const place = port.locate(name('0'));
    if (!place.found || place.kind !== 'box') throw Error('missing first bar');
    return place.box.left;
  };
  const first = left();
  for (let i = 0; i < 5; i++) expect(left()).toBe(first);
  view.rerender(draw([...categories].reverse()));
  expect(left()).toBeGreaterThan(first + 1000);
});
