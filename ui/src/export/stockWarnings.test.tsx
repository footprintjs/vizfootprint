// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { exportView, readViewExport, lineRenderer, scatterRenderer } from '../index.js';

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
