// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { layered } from 'vizfootprint/analysis';
import { autoLayout, bindChartExport, boxNode, emptySelection, exportView, networkRenderer, readViewExport, lineRenderer, scatterRenderer } from '../index.js';

import { mountedChart, scatterState, yFrame } from './stock.coverage.helpers.js';

const rows = ['2026-04-01T23:00:00-05:00', '2026-04-02T01:00:00Z', '2026-04-02T05:00:00Z']
  .map((date, n) => ({ date, value: n + 1 }));
const points = [{ id: 'one', x: 1, y: 5 }, { id: 'two', x: 3, y: 12 }];

it.each([true, false])('exports each actual warning once with caption %s', async caption => {
  const session = buildDashboard({ defaultTable: 'points', actors: { plot: { actor: 'user' } },
    data: { points: { rows } } }).createSession();
  const overview = await session.overview();
  const line = mountedChart(lineRenderer), scatter = mountedChart(scatterRenderer);
  const provenance = { overview, revision: session.revision, viewId: 'plot' };
  const dated = (data: typeof rows) => ({ ...scatterState(data), encodings: { x: 'date', y: 'value' } });
  function checkNotice(container: Element, file: string, selector: string) {
    const notice = container.querySelector(selector)!.textContent!;
    const root = new DOMParser().parseFromString(file, 'image/svg+xml').documentElement;
    expect(readViewExport(file).warnings).toEqual([notice]);
    expect(root.querySelector('svg')!.textContent).not.toContain(notice);
    expect([...root.children].filter(node => node.localName === 'text')
      .slice(caption ? 1 : 0).map(node => node.textContent).join('')).toBe(notice);
  }
  const mixed = line.view.updateForExport({ state: dated(rows), provenance });
  expect(line.element.querySelector('.vzf-date-order-note')!.textContent).toContain('2 of 3');
  checkNotice(line.element, exportView(line.view, { format: 'svg', paint: mixed, caption }), '.vzf-date-order-note');
  const plain = line.view.updateForExport({ state: dated(rows.slice(1)), provenance });
  expect(readViewExport(exportView(line.view, { format: 'svg', paint: plain, caption })).warnings).toEqual([]);
  const outside = scatter.view.updateForExport({ state: { ...scatterState(points), frame: yFrame }, provenance });
  checkNotice(scatter.element, exportView(scatter.view, { format: 'svg', paint: outside, caption }), '.vzf-frame-warnings li');
  scatter.dispose();
  line.dispose();
});

it.each([['a map the chart lays out', true], ['places of the host', false]])('exports a network with a note on %s: the note once, and the whole plot', async (_what, laidOut) => {
  const items = [1, 2, 3].map((item) => ({ item, name: `thing ${item}`, x: item * 100, y: item % 2 }));
  const steps = [{ step: 1, uses: 1, makes: 2 }, { step: 2, uses: 2, makes: 3 }, { step: 3, uses: 3, makes: 9 }];
  const session = buildDashboard({ defaultTable: 'items', actors: { recipe: { actor: 'user' } }, data: { items: { rows: items }, steps: { rows: steps } } }).createSession();
  const element = document.createElement('main');
  document.body.append(element);
  const layer = (layerId: string, rows: readonly object[], encodings: Record<string, string>) => ({ layerId, table: layerId, rows: rows as never, encodings });
  const callbacks = { emit() {}, hover() {}, reencodeRequest() {}, navigate() {} };
  const bound = bindChartExport(networkRenderer, element, { viewId: 'recipe', callbacks }, { node: laidOut ? boxNode() : { shape: { r: 4 }, draw: ({ node }) => <text>{node.label}</text> }, ...(laidOut && { layout: autoLayout(layered) }), edgeKeyField: 'step' });
  if (!bound.ok) throw new Error(bound.gap.detail);
  const at: Record<string, string> = laidOut ? {} : { sourceX: 'uses', sourceY: 'uses', targetX: 'makes', targetY: 'makes' };
  const paint = bound.view.updateForExport({
    state: { rows: [], encodings: {}, selection: emptySelection(), theme: {}, hover: null, size: { width: 520, height: 340 },
      layers: [layer('items', items, { key: 'item', label: 'name', ...(!laidOut && { x: 'x', y: 'y' }) }), layer('steps', steps, { key: 'step', source: 'uses', target: 'makes', ...at })] },
    provenance: { overview: await session.overview(), revision: session.revision, viewId: 'recipe' },
  });
  const file = exportView(bound.view, { format: 'svg', paint, caption: false });
  const note = 'Not drawn: 1 edge to a node that is not in the table.';
  expect(readViewExport(file).warnings).toEqual([note]);
  const root = new DOMParser().parseFromString(file, 'image/svg+xml').documentElement;
  expect([...root.children].filter(({ localName }) => localName === 'text').map(({ textContent }) => textContent).join('')).toBe(note);
  const plot = root.querySelector('svg')!;
  expect(plot.textContent).not.toContain(note);
  for (const { name } of items) expect(plot.textContent).toContain(name);
  bound.view.unmount();
  element.remove();
});
