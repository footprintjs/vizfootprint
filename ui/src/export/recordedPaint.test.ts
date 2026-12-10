// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { buildDashboardAsync } from 'vizfootprint/def';
import { exportView, readViewExport, scatterRenderer, type ChartPaint } from '../index.js';
import { mountedChart, scatterState, yFrame } from './stock.coverage.helpers.js';

it('pairs each completed paint with its host snapshot across data replacement and a historical count gap', async () => {
  const firstRows = [{ id: 'a', x: 1, y: 5 }, { id: 'b', x: 3, y: 12 }];
  const laterRows = [{ id: 'c', x: 10, y: 2 }, { id: 'd', x: 20, y: 4 }, { id: 'e', x: 30, y: 6 }];
  let edition = { rows: firstRows, version: 'edition-one' };
  const dashboard = await buildDashboardAsync({
    defaultTable: 'points', actors: { plot: { actor: 'user' } },
    data: { points: { source: { format: 'rows', via: 'http', at: 'https://example.test/points' } } },
  }, { sources: [{ via: 'http', open: async () => ({
    capabilities: { live: false, pushdown: false },
    snapshot: async () => ({ ...edition, retrievedAt: '2026-12-10T00:00:00Z' }), close: async () => {},
  }) }] });
  const session = dashboard.createSession();
  const select = (value: number) => session.dispatch({ verb: 'select', viewId: 'plot', field: 'x', value,
    cause: { requestedBy: 'user', computedBy: 'user', intent: 'select a point' } });
  const chart = mountedChart(scatterRenderer);
  const update = async () => {
    const overview = await session.overview({ rowCounts: true });
    const paint = chart.view.updateForExport({
      state: { ...scatterState(edition.rows), frame: yFrame },
      provenance: { viewId: 'plot', revision: session.revision, overview },
    });
    return { paint, overview };
  };
  const save = (paint: ChartPaint) => exportView(chart.view, { paint, format: 'svg' });
  const drawing = (file: string) => new DOMParser().parseFromString(file, 'image/svg+xml');
  try {
    await select(1);
    const first = await update();
    const original = save(first.paint);
    const warning = chart.element.querySelector('.vzf-frame-warnings li')!.textContent;
    expect(warning).toBeTruthy();
    expect(readViewExport(original)).toMatchObject({ provenanceSource: 'host', commit: first.overview.time.cursor,
      sources: { points: 'edition-one' }, warnings: [warning] });
    expect(drawing(original).querySelectorAll('circle')).toHaveLength(2);
    expect(drawing(original).querySelector('svg > text')!.textContent).toContain('Host provenance');

    edition = { rows: laterRows, version: 'edition-two' };
    await dashboard.refresh(['points']);
    await select(10);
    const later = await update();
    expect(later.overview.time.cursor).not.toBe(first.overview.time.cursor);
    const newer = save(later.paint);
    expect(() => save(first.paint)).toThrow('paint');
    expect(readViewExport(newer)).toMatchObject({ commit: later.overview.time.cursor, sources: { points: 'edition-two' }, warnings: [] });
    expect(drawing(newer).querySelectorAll('circle')).toHaveLength(3);

    session.seek(first.overview.time.cursor!);
    const historical = await update();
    expect(historical.overview.selectedRowCount).toBeNull();
    expect(historical.overview.time.notJudged).toEqual([{ table: 'points', reason: 'data-replaced' }]);
    const replayed = exportView(chart.view, { paint: historical.paint, format: 'svg', caption: false });
    expect(readViewExport(replayed)).toMatchObject({ provenanceSource: 'host', commit: first.overview.time.cursor,
      sources: { points: 'edition-two' }, warnings: ['points: not judged (data-replaced)'] });
    expect(drawing(replayed).documentElement.lastElementChild?.textContent).toBe('points: not judged (data-replaced)');
    expect(() => save(later.paint)).toThrow('paint');
    expect(readViewExport(original).sources.points).toBe('edition-one');
  } finally { chart.dispose(); }
});
