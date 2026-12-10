// @vitest-environment jsdom
/**
 * THE HOOKS EACH BUILT-IN CHART DRAWS ARE THE ONES `placementOf` ASKS FOR, so the two cannot drift.
 *
 * Each chart is rendered with known fields, inside an element of its own, and described the way a host describes it
 * (`ViewOnScreen`). Then, for every column of the table:
 * - a placed look finds exactly one element on the page, the hook of that column;
 * - a look with no place finds no hook of that column on the page;
 * and the hooks the chart drew, read off the page, are exactly the places `placesOf` names for the view.
 *
 * | chart          | hooks drawn                                         |
 * |----------------|-----------------------------------------------------|
 * | scatter        | x and y axis titles, the legend of its colour field |
 * | line           | x and y axis titles, the legend of its series field |
 * | bar            | the category axis title                             |
 * | histogram      | the x axis title                                    |
 * | heatmap        | x and y axis titles                                 |
 * | box plot       | x and y axis titles                                 |
 * | table          | one header per column                               |
 * | map            | the region field's label                            |
 * | network        | none                                                |
 * | layered frame  | the merged axis titles, where every layer agrees    |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { cleanup, render } from '@testing-library/react';
import { locatePort } from '../contract/locate.js';
import { layeredRenderer } from '../contract/renderers.js';
import { emptySelection } from '../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type ResolvedChannel } from '../contract/types.js';
import { VizScatter } from '../charts/VizScatter.js';
import { VizLine } from '../charts/VizLine.js';
import { VizBar } from '../charts/VizBar.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { VizHeatmap } from '../charts/VizHeatmap.js';
import { VizBoxPlot } from '../charts/VizBoxPlot.js';
import { VizTable } from '../charts/VizTable.js';
import { VizMap, type GeoFeature } from '../charts/VizMap.js';
import { VizNetwork } from '../charts/VizNetwork.js';
import { placementOf, whereOnPage, type ViewOnScreen } from './index.js';
import { said } from './words.js';
import { COLUMN_PLACES, placesOf } from './columnLook.js';

afterEach(cleanup);

const port = locatePort();
const COLUMNS = ['price', 'rating', 'team', 'week', 'sales', 'id', 'name', 'state', 'weight'] as const;

type Described = Omit<ViewOnScreen, 'locate' | 'element'>;
interface Case { readonly kind: string; readonly chart: () => ReactElement; readonly view: Described }

const square = (name: string): GeoFeature => ({ type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] } });
const box = (category: string) => ({ category, q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, outliers: [], count: 5 });

const CASES: readonly Case[] = [
  { kind: 'scatter', view: { shows: { x: 'price', y: 'rating' }, colorField: 'team' },
    chart: () => <VizScatter xField="price" yField="rating" colorField="team" data={[{ id: 'a', x: 1, y: 2, category: 'red', rowIds: ['a'] }, { id: 'b', x: 2, y: 3, category: 'blue', rowIds: ['b'] }]} /> },
  { kind: 'line', view: { shows: { x: 'week', y: 'sales' }, colorField: 'team' },
    chart: () => <VizLine dateField="week" valueField="sales" encoding={{ color: 'team' }} data={[{ at: 1, value: 2, series: 'red' }, { at: 2, value: 3, series: 'red' }, { at: 1, value: 1, series: 'blue' }, { at: 2, value: 4, series: 'blue' }]} /> },
  { kind: 'bar', view: { shows: { x: 'team' }, bands: ['x'] },
    chart: () => <VizBar field="team" data={[{ category: 'red', count: 2 }, { category: 'blue', count: 3 }]} /> },
  { kind: 'histogram', view: { shows: { x: 'price' } },
    chart: () => <VizHistogram field="price" data={[{ x0: 0, x1: 1, count: 2 }, { x0: 1, x1: 2, count: 3 }]} /> },
  { kind: 'heatmap', view: { shows: { x: 'price', y: 'team' }, bands: ['y'] },
    chart: () => <VizHeatmap xField="price" yField="team" data={[{ x0: 0, x1: 1, y: 'red', count: 2 }]} /> },
  { kind: 'box plot', view: { shows: { x: 'team', y: 'price' }, bands: ['x'] },
    chart: () => <VizBoxPlot xField="team" yField="price" data={[box('red'), box('blue')]} /> },
  { kind: 'table', view: { shows: {}, rowField: 'id', headers: ['id', 'name'] },
    chart: () => <VizTable data={[{ id: 'a', name: 'x' }]} columns={['id', 'name']} /> },
  { kind: 'map', view: { shows: {}, categoryField: 'state' },
    chart: () => <VizMap geo={{ type: 'FeatureCollection', features: [square('Ohio')] }} coordinates="planar" regionField="state" data={[]} /> },
  { kind: 'network', view: { shows: {}, rowField: 'id' },
    chart: () => <VizNetwork nodes={[{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 1, y: 1 }]} edges={[]} keyField="id" /> },
];

/** The column hooks a chart drew, read off the page: `place:field`, in page order. */
const hooksOn = (root: Element): string[] =>
  [...root.querySelectorAll('[data-vzf][data-field]')]
    .map((el) => [el.getAttribute('data-vzf')!, el.getAttribute('data-field')!] as const)
    .filter(([place]) => (COLUMN_PLACES as readonly string[]).includes(place))
    .map(([place, field]) => `${place}:${field}`);

/** Every column of the table, looked at on the drawn view: each placed look finds its one hook, the rest none. */
function everyColumnOn(root: Element, element: string, described: Described): void {
  const view: ViewOnScreen = { locate: port, element, ...described };
  const lookup = (id: string) => (id === 'v' ? view : undefined);
  expect(hooksOn(root).sort()).toEqual(placesOf(view).map(({ place, field }) => `${place}:${field}`).sort());
  for (const field of COLUMNS) {
    const answer = placementOf({ looksAt: { viewId: 'v', field } }, lookup);
    if (answer.placed) {
      const target = answer.placement.target;
      if (target.on !== 'element') throw new Error('a column look points at an element');
      const found = document.querySelectorAll(target.selector);
      expect(found, `${element} ${field}`).toHaveLength(1);
      expect(found[0]!.getAttribute('data-field')).toBe(field);
      expect(root.contains(found[0]!)).toBe(true);
    } else {
      expect(answer.reason).toBe('field-not-shown');
      expect(hooksOn(root).some((hook) => hook.endsWith(`:${field}`))).toBe(false);
    }
  }
  // the whole view: its own element
  const whole = placementOf({ looksAt: { viewId: 'v' } }, lookup);
  if (!whole.placed || whole.placement.target.on !== 'element') throw new Error('a view look points at the view');
  expect(document.querySelectorAll(whole.placement.target.selector)).toHaveLength(1);
}

describe('each built-in chart draws the hooks a look at a column asks for', () => {
  it.each(CASES)('$kind', ({ kind, chart, view }) => {
    const id = `view-${kind.replace(' ', '-')}`;
    const { container } = render(<div id={id}>{chart()}</div>);
    everyColumnOn(container, `#${id}`, view);
  });

  it('the network names no column, so a look at any column has no place on it', () => {
    const { container } = render(<div id="n"><VizNetwork nodes={[{ id: 'a', x: 0, y: 0 }]} edges={[]} keyField="id" /></div>);
    expect(hooksOn(container)).toEqual([]);
    expect(placementOf({ looksAt: { viewId: 'v', field: 'id' } }, () => ({ locate: port, element: '#n', shows: {}, rowField: 'id' }))).toMatchObject({ placed: false, reason: 'field-not-shown' });
  });

  it('an axis title is the hook a person reads: the hook holds the title\'s words', () => {
    const { container } = render(<div id="s"><VizScatter xField="price" yField="rating" xLabel="Cost" data={[{ id: 'a', x: 1, y: 2 }]} /></div>);
    expect(container.querySelector('#s [data-vzf="axis-title"][data-field="price"]')!.textContent).toContain('Cost');
    expect(container.querySelector('#s [data-vzf="axis-title"][data-field="rating"]')!.textContent).toContain('rating');
  });

  it('a scatter of one colour group draws no legend: the host\'s `colorField` still asks for one, and the page answers no place, never a pointer at nothing', () => {
    const { container } = render(<div id="one"><VizScatter xField="price" yField="rating" colorField="team" data={[{ id: 'a', x: 1, y: 2, category: 'red' }, { id: 'b', x: 2, y: 3, category: 'red' }]} /></div>);
    expect(hooksOn(container)).toEqual(['axis-title:price', 'axis-title:rating']);
    const answer = placementOf({ looksAt: { viewId: 'v', field: 'team' } }, () => ({ locate: port, element: '#one', shows: { x: 'price', y: 'rating' }, colorField: 'team' }));
    if (!answer.placed) throw new Error('expected a placement');
    expect(whereOnPage(container)(answer.placement, 'first')).toEqual({ found: false, status: 'no-place', says: said.noElement(answer.placement.target as never) });
    expect(said.noElement(answer.placement.target as never)).toBe('the legend of "team" has no place on screen: no element matches it.');
  });

  it('a chart with no axes draws no axis hook: the guide that draws the title owns the hook', () => {
    const { container } = render(<VizScatter xField="price" yField="rating" axes={false} data={[{ id: 'a', x: 1, y: 2 }]} />);
    expect(hooksOn(container)).toEqual([]);
  });
});

describe('a layered frame', () => {
  const shared = (domain: readonly [number, number]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain }) as ResolvedChannel;
  const FRAME = { x: shared([0, 10]), y: shared([0, 10]) };
  function drawFrame(id: string, yOfTwo: string, xLabel?: string): HTMLElement {
    const el = document.createElement('div');
    el.id = id;
    document.body.appendChild(el);
    const layers = [
      { layerId: 'one', table: 't', rows: [{ id: 'a', price: 1, rating: 2 }], encodings: { x: 'price', y: 'rating' } },
      { layerId: 'two', table: 't', rows: [{ id: 'b', price: 3, [yOfTwo]: 4 }], encodings: { x: 'price', y: yOfTwo } },
    ];
    layeredRenderer({ layers: { one: { kind: 'point' }, two: { kind: 'line' } }, ...(xLabel === undefined ? {} : { xLabel }) })
      .mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION, callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } })
      .update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 400, height: 300 }, layers, frame: FRAME });
    return el;
  }
  afterEach(() => { document.body.innerHTML = ''; });

  it('the merged axis carries the one field every layer draws there', () => {
    const el = drawFrame('f1', 'rating');
    expect(hooksOn(el)).toEqual(['axis-title:price', 'axis-title:rating']);
    everyColumnOn(el, '#f1', { shows: { x: 'price', y: 'rating' } });
  });

  it('an axis two layers draw two columns on carries no field, so the host names none there and a look has no place', () => {
    const el = drawFrame('f2', 'stars');
    expect(hooksOn(el)).toEqual(['axis-title:price']);
    everyColumnOn(el, '#f2', { shows: { x: 'price' } });
  });

  it('the host\'s own words on the axis keep the field\'s hook', () => {
    const el = drawFrame('f3', 'rating', 'mine');
    const x = el.querySelector('[data-vzf="axis-title"][data-field="price"]')!;
    expect(x.textContent).toBe('mine');
  });
});
